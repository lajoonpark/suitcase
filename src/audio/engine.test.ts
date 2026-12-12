import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CAST } from "@/band/sounds";
import { NEUTRAL_MIX } from "@/levers/levers";
import { Timeline } from "@/music/timeline";
import type { NoteEvent } from "@/music/types";
import { ev } from "@/test/helpers";
import { AudioEngine } from "./engine";

/** Just enough of Tone: a clock the test moves, and a transport that remembers where it was before a restart. */
const tone = vi.hoisted(() => {
  const clock = { time: 0, startedAt: Infinity, before: { startedAt: Infinity, stoppedAt: Infinity } };
  const ticks = (from: number, time: number) => Math.max(0, time - from) * 192 * 2; // 120 BPM
  const transport = {
    PPQ: 192,
    seconds: 0,
    ticks: 0,
    bpm: { value: 120, rampTo: vi.fn(), getValueAtTime: () => 120 },
    tick: (() => {}) as (time: number) => void,
    scheduleRepeat(fn: (time: number) => void) {
      transport.tick = fn;
      return 1;
    },
    clear() {},
    cancel() {},
    stop() {
      if (clock.startedAt !== Infinity) clock.before = { startedAt: clock.startedAt, stoppedAt: clock.time };
      clock.startedAt = Infinity;
    },
    start(at: number | string) {
      clock.startedAt = typeof at === "number" ? at : clock.time + 0.05 + Number(at.slice(1));
    },
    getTicksAtTime: (time: number) =>
      time >= clock.startedAt ? ticks(clock.startedAt, time) : time < clock.before.stoppedAt ? ticks(clock.before.startedAt, time) : 0,
  };
  return { clock, transport };
});

const fake = vi.hoisted(() => ({ tone: null as null | ReturnType<typeof import("@/test/fakeTone").fakeTone> }));

vi.mock("tone", async () => {
  const { fakeTone } = await import("@/test/fakeTone");
  fake.tone = fakeTone();
  return {
    ...fake.tone.module,
    start: async () => {},
    getDestination: () => ({}),
    getTransport: () => tone.transport,
    getContext: () => ({
      lookAhead: 0,
      rawContext: { outputLatency: 0.02, baseLatency: 0.01 },
      destination: {},
      createBuffer: (channels: number, length: number) => {
        const data = Array.from({ length: channels }, () => new Float32Array(length));
        return { getChannelData: (c: number) => data[c] };
      },
    }),
    immediate: () => tone.clock.time,
    now: () => tone.clock.time + 0.05,
  };
});

const header = { title: "x", bpm: 120, key: "C", scale: "major", bars: 2 };

describe("AudioEngine.nowBeat", () => {
  beforeEach(() => {
    tone.clock.time = 10;
  });

  it("stands at the new song's start from the moment it is put on, not where the old one was", async () => {
    const engine = new AudioEngine();
    await engine.preload();
    engine.play(new Timeline(), header);
    await engine.preload();
    tone.clock.time = 20;
    expect(engine.nowBeat()).toBeGreaterThan(10); // well into the first song
    engine.stop();
    engine.play(new Timeline(), header);
    await engine.preload();
    expect(engine.nowBeat()).toBe(-4);
    tone.clock.time = 20.08; // under way, but not heard yet
    expect(engine.nowBeat()).toBe(-4);
    tone.clock.time = 21.13;
    expect(engine.nowBeat()).toBeCloseTo(-2);
  });
});

describe("AudioEngine stopped early", () => {
  it("rests past the last note when told to, so none are left on the glass, and still replays from the top", async () => {
    tone.clock.time = 10;
    const engine = new AudioEngine();
    await engine.preload();
    const timeline = new Timeline();
    timeline.add([ev("piano", 69, 0), ev("piano", 69, 11)]); // the last one is past the header's two bars
    engine.play(timeline, header);
    await engine.preload();
    tone.clock.time = 13;
    engine.stop("end");
    expect(engine.isPlaying()).toBe(false);
    expect(engine.nowBeat()).toBeGreaterThan(12);
    engine.play(timeline, header);
    await engine.preload();
    expect(engine.nowBeat()).toBe(-4);
    engine.stop();
    expect(engine.nowBeat()).toBe(-4);
  });
});

describe("AudioEngine tempo", () => {
  it("never ramps from a tempo to itself: Tone divides by the change, and its clock drops ticks", async () => {
    const { rampTo } = tone.transport.bpm;
    rampTo.mockClear();
    const engine = new AudioEngine();
    await engine.preload();
    engine.play(new Timeline(), header);
    await engine.preload();
    engine.setMix({ ...NEUTRAL_MIX, filterHz: 900 });
    expect(rampTo).not.toHaveBeenCalled();
    engine.setMix({ ...NEUTRAL_MIX, tempoScale: 1.2 });
    expect(rampTo).toHaveBeenCalledTimes(1);
    expect(rampTo).toHaveBeenCalledWith(144, 0.3);
    engine.setMix({ ...NEUTRAL_MIX, tempoScale: 1.2, gainDb: 3 });
    expect(rampTo).toHaveBeenCalledTimes(1);
    engine.setMix(NEUTRAL_MIX);
    expect(rampTo).toHaveBeenLastCalledWith(120, 0.3);
  });
});

describe("AudioEngine at the end of a song", () => {
  beforeEach(() => {
    tone.clock.time = 10;
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function nearEnd() {
    const engine = new AudioEngine();
    await engine.preload();
    const timeline = new Timeline();
    timeline.markStreamPosition(0, true);
    const ended = vi.fn();
    engine.setOnEnded(ended);
    engine.play(timeline, header);
    await engine.preload();
    tone.clock.time = 17; // two bars and the lead-in take 6 s
    tone.transport.tick(17.05);
    return { engine, timeline, ended };
  }

  it("says so without waiting for the screen, so a tab in the background hears it too", async () => {
    const { engine, ended } = await nearEnd(); // this fake Tone has no Draw at all
    await vi.advanceTimersByTimeAsync(100);
    expect(ended).toHaveBeenCalledTimes(1);
    expect(engine.isPlaying()).toBe(false);
    expect(engine.nowBeat()).toBeGreaterThan(8);
  });

  it("leaves a song alone that was put on in that moment", async () => {
    const { engine, timeline, ended } = await nearEnd();
    engine.play(timeline, header);
    await vi.advanceTimersByTimeAsync(100);
    expect(ended).not.toHaveBeenCalled();
    expect(engine.isPlaying()).toBe(true);
  });
});

describe("AudioEngine's band", () => {
  /** A playing engine, and the song's clock. One call of tick() plays what starts in the next quarter second. */
  async function playing(events: ReturnType<typeof ev>[]) {
    const nodes = fake.tone!.nodes;
    nodes.length = fake.tone!.loads.length = 0;
    tone.clock.time = 10;
    const engine = new AudioEngine();
    await engine.preload();
    const timeline = new Timeline();
    timeline.add(events);
    timeline.markStreamPosition(0, true);
    engine.play(timeline, { ...header, bars: 8 }, 0);
    await engine.preload();
    const tick = (beat: number) => tone.transport.tick(tone.clock.startedAt + beat / 2);
    const settle = () => new Promise((r) => setTimeout(r));
    const sampler = (folder: string) => nodes.find((n) => JSON.stringify(n.options.urls ?? "").includes(`/${folder}/`));
    return { engine, timeline, nodes, tick, settle, heard: (folder: string) => sampler(folder)?.played.length ?? 0, sampler };
  }
  const tune = [0, 1, 2, 3].map((beat) => ev("piano", 69, beat));

  beforeEach(() => fake.tone?.slow.clear());

  it("plays a chair on the instrument it was given", async () => {
    const s = await playing(tune);
    await s.settle();
    s.engine.setCast({ ...DEFAULT_CAST, piano: "violin" });
    await s.settle();
    s.tick(0);
    expect([s.heard("violin"), s.heard("piano")]).toEqual([1, 0]);
  });

  it("stays on the old instrument until the new one has loaded", async () => {
    const s = await (fake.tone!.slow.add("violin"), playing(tune));
    s.engine.setCast({ ...DEFAULT_CAST, piano: "violin" });
    await s.settle();
    s.tick(0);
    expect(s.heard("piano")).toBe(1);
    fake.tone!.loads.find((l) => l.baseUrl.includes("violin"))!.finish();
    await s.settle();
    s.tick(1);
    expect([s.heard("violin"), s.heard("piano")]).toEqual([1, 1]);
  });

  it("goes by the last choice, however late an earlier one loads", async () => {
    const s = await (fake.tone!.slow.add("violin"), playing(tune));
    s.engine.setCast({ ...DEFAULT_CAST, piano: "violin" });
    s.engine.setCast({ ...DEFAULT_CAST, piano: "music box" });
    await s.settle();
    fake.tone!.loads.find((l) => l.baseUrl.includes("violin"))!.finish();
    await s.settle();
    s.tick(0);
    expect(s.heard("violin")).toBe(0);
    expect(s.nodes.find((n) => n.kind === "PolySynth")!.played).toHaveLength(1);
  });

  it("stays on the old instrument when the new one can't be loaded", async () => {
    const s = await (fake.tone!.slow.add("violin"), playing(tune));
    s.engine.setCast({ ...DEFAULT_CAST, piano: "violin" });
    for (const l of fake.tone!.loads) if (l.baseUrl.includes("violin")) l.fail();
    await s.settle();
    s.tick(0);
    expect(s.heard("piano")).toBe(1);
  });

  it("silences a player who sits out mid-note, and has them heard again mid-note: they play on, unheard", async () => {
    const s = await playing([ev("guitar", 60, 0, 4), ev("guitar", 60, 4, 4), ev("guitar", 60, 8, 4)]);
    const level = (folder: string) => s.sampler(folder)!.into!.gain.value;
    s.tick(0);
    s.engine.setMix({ ...NEUTRAL_MIX, out: ["guitar"] });
    expect([level("guitar"), level("piano")]).toEqual([0, 1]);
    s.tick(4);
    s.timeline.add([ev("guitar", 64, 4.1, 3)]);
    s.tick(5);
    s.engine.setMix({ ...NEUTRAL_MIX, out: [] });
    expect(level("guitar")).toBe(1);
    expect(s.heard("guitar")).toBe(3); // nothing was skipped, so the note they come back on is sounding
  });
});

describe("AudioEngine.render", () => {
  beforeEach(() => {
    tone.clock.time = 10;
    fake.tone!.nodes.length = 0;
    fake.tone!.renders.length = 0;
  });

  const render = async (events: NoteEvent[]) => {
    const engine = new AudioEngine();
    await engine.preload();
    const before = fake.tone!.nodes.length;
    const bytes = await engine.render(events, header, NEUTRAL_MIX, { ...DEFAULT_CAST, piano: "violin" });
    const made = fake.tone!.nodes.slice(before);
    /** When each note of an instrument sounds: its place in its take, and how long that take is. */
    const played = (kind: string, folder = "") =>
      // To a tenth of a second: hands are not that exact.
      made.flatMap((n) => (n.kind === kind && JSON.stringify(n.options.urls ?? "").includes(folder) ? n.played.map((args) => Math.round(Number(args[2]) * 10) / 10) : []));
    return { engine, bytes, made, played };
  };

  it("plays the song into a file of its own, on the instruments of the cast, and leaves the one that is on alone", async () => {
    const { engine, bytes, made, played } = await render([ev("piano", 60, 0), ev("bass", 40, 2, 2)]);
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe("RIFF");
    expect(bytes).toHaveLength(44 + 6 * 44100 * 4);
    expect(made.length).toBeGreaterThan(0);
    expect(made.every((n) => fake.tone!.renders.includes(n.options.context as never))).toBe(true);
    expect(played("Sampler", "violin")).toEqual([0]);
    expect(played("Sampler", "bass")).toEqual([1]);
    expect(engine.isPlaying()).toBe(false);
  });

  it("makes a long song in short takes, so that it doesn't take ever longer", async () => {
    const { played } = await render(Array.from({ length: 10 }, (_, i) => ev("piano", 60, i * 2))); // one a second
    expect(played("Sampler", "violin")).toEqual([0, 1, 2, 0, 1, 2, 0, 1, 2, 0]);
    const master = fake.tone!.renders.filter((r) => r.seconds > 6);
    expect(master).toHaveLength(1); // only the one everything comes together in
    expect(master[0].usedClock).toBe(false); // skips Tone's JS clock loop across the whole song
  });

  it("records each kind of drum hit a few times, and no more", async () => {
    const { played } = await render(Array.from({ length: 40 }, (_, i) => ev("drums", 36, i)));
    expect(played("Sampler", "drum-kit")).toHaveLength(3);
  });

  it("keeps bass and drums apart from the players who stand in the room, so each gets its own share of it", async () => {
    const { made } = await render([ev("piano", 60, 0), ev("bass", 40, 0), ev("drums", 36, 0)]);
    expect(made.filter((n) => n.kind === "ToneBufferSource")).toHaveLength(2);
  });

  it("fails when an instrument can't be had, rather than leaving it out", async () => {
    const engine = new AudioEngine();
    fake.tone!.slow.add("harp");
    await engine.preload();
    const made = engine.render([ev("guitar", 60, 0)], header, NEUTRAL_MIX, { ...DEFAULT_CAST, guitar: "harp" });
    const refused = expect(made).rejects.toThrow();
    await new Promise((r) => setTimeout(r));
    for (const l of fake.tone!.loads) if (l.baseUrl.includes("harp")) l.fail();
    await refused;
    fake.tone!.slow.clear();
  });

  it("includes rain and crackle in the audio file only when turned up", async () => {
    const engine = new AudioEngine();
    await engine.preload();
    const beforeDry = fake.tone!.nodes.length;
    await engine.render([ev("piano", 60, 0)], header, NEUTRAL_MIX, DEFAULT_CAST);
    const drySources = fake.tone!.nodes.slice(beforeDry).filter((n) => n.kind === "ToneBufferSource");
    expect(drySources).toHaveLength(1); // only the mixed band buffer

    const beforeWet = fake.tone!.nodes.length;
    await engine.render([ev("piano", 60, 0)], header, { ...NEUTRAL_MIX, rain: 0.7, crackle: 0.4 }, DEFAULT_CAST);
    const wetNodes = fake.tone!.nodes.slice(beforeWet);
    const wetSources = wetNodes.filter((n) => n.kind === "ToneBufferSource");
    expect(wetSources.length).toBeGreaterThan(1);
    const bus = wetNodes.find((n) => n.kind === "Volume")!;
    const fadedOut = wetNodes.filter((n) => n.kind === "Gain" && n.into === bus && n.gain.ramps.some(([v]) => v === 0));
    expect(fadedOut).toHaveLength(2);
  });
});

describe("AudioEngine textures", () => {
  beforeEach(() => {
    tone.clock.time = 10;
    fake.tone!.nodes.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("never starts textures when a song has none, silences them on stop and end, and brings them back on replay", async () => {
    const engine = new AudioEngine();
    await engine.preload();
    const timeline = new Timeline();
    timeline.markStreamPosition(0, true);
    const before = fake.tone!.nodes.length;
    engine.play(timeline, header);
    await engine.preload();
    expect(fake.tone!.nodes.slice(before).filter((n) => n.kind === "ToneBufferSource")).toHaveLength(0);

    const rainy = { ...NEUTRAL_MIX, rain: 0.7 };
    engine.setMix(rainy);
    const textureNodes = fake.tone!.nodes.slice(before);
    const bus = fake.tone!.nodes.find((n) => n.kind === "Volume")!;
    const rainGain = textureNodes.find((n) => n.kind === "Gain" && n.into === bus)!;
    expect(rainGain.gain.value).toBeGreaterThan(0);

    engine.stop();
    expect(rainGain.gain.value).toBe(0);

    // Playing again brings back the level on the desk.
    engine.play(timeline, header);
    await engine.preload();
    expect(rainGain.gain.value).toBeGreaterThan(0);

    // Reaching the end of the song silences it too.
    tone.clock.time = 17;
    tone.transport.tick(17.05);
    await vi.advanceTimersByTimeAsync(100);
    expect(rainGain.gain.value).toBe(0);
  });

  it("pours in a storm whatever the knobs say, and goes back to the desk's rain after", async () => {
    const engine = new AudioEngine();
    await engine.preload();
    const timeline = new Timeline();
    timeline.markStreamPosition(0, true);
    const before = fake.tone!.nodes.length;
    engine.play(timeline, header);
    await engine.preload();
    engine.setStorm(true);
    const bus = fake.tone!.nodes.find((n) => n.kind === "Volume")!;
    const rainGain = fake.tone!.nodes.slice(before).find((n) => n.kind === "Gain" && n.into === bus)!;
    expect(rainGain.gain.value).toBeGreaterThan(0);
    engine.setStorm(false);
    expect(rainGain.gain.value).toBe(0);
  });
});
