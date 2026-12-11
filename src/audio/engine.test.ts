import { beforeEach, describe, expect, it, vi } from "vitest";
import { NEUTRAL_MIX } from "@/levers/levers";
import { Timeline } from "@/music/timeline";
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
    scheduleRepeat: () => 1,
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

vi.mock("tone", () => {
  class Part {
    volume = { value: 0, rampTo() {} };
    frequency = { value: 0, rampTo() {} };
    wet = { rampTo() {} };
    ready = Promise.resolve();
    chain = () => this;
    connect = () => this;
    releaseAll = () => this;
  }
  return {
    Volume: Part, Limiter: Part, Reverb: Part, Filter: Part, Sampler: Part, MembraneSynth: Part, NoiseSynth: Part, MetalSynth: Part,
    loaded: async () => {},
    start: async () => {},
    getDestination: () => new Part(),
    getTransport: () => tone.transport,
    getContext: () => ({ lookAhead: 0, rawContext: { outputLatency: 0.02, baseLatency: 0.01 } }),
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
