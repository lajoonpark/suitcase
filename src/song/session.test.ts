import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComposeRequest } from "@/lang/prompt";
import { useBandStore } from "@/band/bandStore";
import { castFrom, DEFAULT_CAST } from "@/band/sounds";
import { useKnobStore } from "@/levers/knobStore";
import { NO_TRIMS } from "@/levers/levers";
import { deskMix, useTrimStore } from "@/levers/trimStore";
import { barOf } from "@/music/pitch";
import { Timeline } from "@/music/timeline";
import { USUAL_VOLUMES } from "@/music/types";
import { sharedTapeSchema, type SharedTape } from "@/tape/tape";
import { tape } from "@/test/helpers";
import { liveHeader } from "./liveHeader";
import { SongSession, type PlaybackEngine } from "./session";

const KNOBS = `[
  Knob("loneliness", "tempo:-", 40),
  Toggle("let it resolve hopefully", "brightness:+", false)
]`;
const HEADER = 'root = Song("Empty Rooms", 120, "A", "minor", 2';
const DRUMS = (bar: number) => `DrumPattern(${bar}, 1, "x...x...x...x...", "....x.......x...", "x.x.x.x.x.x.x.x.")`;
const barLines = (bar: number, piano = "A4") => [
  DRUMS(bar),
  `Chord("Am", ${bar}, 1, 4)`,
  `Note("bass", "A2", ${bar}, 1, 4)`,
  `Note("piano", "${piano}", ${bar}, 2, 1)`,
];

/** An answer, one line per chunk. */
function answer(lines: string[], knobs = "[]"): string[] {
  return [`${HEADER}, ${knobs}, [\n`, ...lines.map((l) => `  ${l},\n`), "])\n"];
}
const opening = () => answer([...barLines(1), ...barLines(2)], KNOBS);
function section(req: ComposeRequest, piano?: string): string[] {
  const lines: string[] = [];
  for (let bar = req.fromBar!; bar <= req.toBar!; bar++) lines.push(...barLines(bar, piano));
  return answer(lines);
}
const refusal = (code: string) => Object.assign(new Error(`refused: ${code}`), { status: 429, code });

/** A request that is accepted and then never says another word. */
const STALL = "stall";

type Reply = typeof STALL | string[] | Error | ((req: ComposeRequest) => string[] | Error);

/** A band on a bench: the test moves the clock and decides what the model answers. */
function bench() {
  const calls: { req: ComposeRequest; signal: AbortSignal }[] = [];
  const replies: Reply[] = [];
  const state = { beat: -4, playing: false, writeMs: 0, hold: null as Promise<void> | null };
  const engine = {
    play: vi.fn((_timeline: Timeline, _header: unknown, from = -4) => {
      state.playing = true;
      state.beat = from;
    }),
    stop: vi.fn((rest: "start" | "end" = "start") => {
      state.playing = false;
      state.beat = rest === "end" ? Math.max(0, ...timeline.all().map((e) => e.startBeat + e.lengthBeats)) + 4 : -4;
    }),
    nowBeat: vi.fn(() => state.beat),
    bpm: vi.fn(() => 120), // 2 s a bar
    isPlaying: vi.fn(() => state.playing),
    setBars: vi.fn(),
  } satisfies PlaybackEngine;
  async function* compose(req: ComposeRequest, signal: AbortSignal) {
    calls.push({ req, signal });
    const next = replies.shift();
    if (next === STALL) {
      await new Promise((_, reject) => signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
    }
    const reply = typeof next === "function" ? next(req) : next === STALL ? [] : (next ?? (req.mode === "new" ? opening() : section(req)));
    if (state.writeMs) await new Promise((r) => setTimeout(r, state.writeMs));
    if (reply instanceof Error) throw reply;
    for (let i = 0; i < reply.length; i++) {
      if (i === reply.length - 1 && state.hold) await state.hold;
      if (signal.aborted) return;
      yield reply[i];
    }
  }
  const timeline = new Timeline();
  const session = new SongSession({ timeline, engine, compose });
  const modes = () => calls.map((c) => (c.req.mode === "new" ? "new" : `${c.req.mode} ${c.req.fromBar}-${c.req.toBar}`));
  const settle = () => vi.advanceTimersByTimeAsync(150);
  /** Moves the song on to this beat and lets the session notice. */
  const playTo = async (beat: number) => {
    state.beat = beat;
    await settle();
  };
  const bars = () => [...new Set(timeline.all().filter((e) => !e.filler).map((e) => barOf(e.startBeat)))].sort((a, b) => a - b);
  const piano = (bar: number) => timeline.window((bar - 1) * 4, bar * 4).filter((e) => e.instrument === "piano").map((e) => e.midi);
  return { calls, replies, state, engine, timeline, session, modes, settle, playTo, bars, piano };
}

beforeEach(() => {
  vi.useFakeTimers();
  useKnobStore.getState().setKnobs([]);
  useBandStore.getState().reset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("opening a song", () => {
  it("starts the band as soon as bar 1 is written, before the answer is finished", async () => {
    const b = bench();
    let finish!: () => void;
    b.state.hold = new Promise((r) => (finish = r));
    const done = b.session.compose("sad");
    await b.settle();
    expect(b.engine.play).toHaveBeenCalledTimes(1);
    expect(b.session.state).toBe("streaming");
    finish();
    await done;
    expect(b.session.state).toBe("playing");
    expect(b.session.header).toMatchObject({ title: "Empty Rooms", bars: 2 });
    expect(useKnobStore.getState().knobs).toHaveLength(2);
    expect(b.bars()).toEqual([1, 2]);
  });

  it("keeps only the opening bars, however many the model writes", async () => {
    const b = bench();
    b.replies.push(answer([1, 2, 3, 4].flatMap((bar) => barLines(bar)), KNOBS));
    await b.session.compose("sad");
    expect(b.bars()).toEqual([1, 2]);
  });

  it("opens at exactly the tempo the model wrote, wherever its controls start, and so does its tape", async () => {
    const b = bench();
    b.replies.push(answer([...barLines(1), ...barLines(2)], '[Knob("energy", "tempo:+,loudness:+", 70), Toggle("rush", "tempo:+", true)]'));
    await b.session.compose("edm song, 120bpm");
    const bpm = () => liveHeader(b.session.header!, deskMix()).bpm;
    expect(bpm()).toBe(120);
    useKnobStore.getState().setValue("energy", 95);
    expect(bpm()).toBe(143);
    const saved = b.session.record()!;
    expect(sharedTapeSchema.safeParse(saved).success).toBe(true);
    useKnobStore.getState().setKnobs([]);
    expect(b.session.load(saved, "t2")).toBe(true);
    expect(bpm()).toBe(143);
    useKnobStore.getState().setValue("energy", 70);
    expect(bpm()).toBe(120);
  });

  it("writes on from bar 2 when the opening has only one bar", async () => {
    const b = bench();
    b.replies.push(answer(barLines(1), KNOBS));
    await b.session.compose("sad");
    expect(b.session.state).toBe("playing");
    expect(b.session.header!.bars).toBe(1);
    await b.playTo(2);
    expect(b.modes()[1]).toBe("next 2-3");
  });

  it("gives the reason when a request is refused after a song that failed", async () => {
    const b = bench();
    b.replies.push([`${HEADER}, ${KNOBS}, [\n`, "])\n"], [`${HEADER}, ${KNOBS}, [\n`, "])\n"]);
    await b.session.compose("sad");
    expect(b.session.error).toMatchObject({ code: "empty" });
    b.replies.push(refusal("quota"));
    await b.session.compose("happy");
    expect(b.session.state).toBe("error");
    expect(b.session.error).toMatchObject({ code: "quota" });
  });

  it("asks once more when the model says nothing, while the song before it plays on", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.replies.push(STALL);
    const done = b.session.compose("happy");
    await vi.advanceTimersByTimeAsync(7_000);
    expect(b.modes()).toEqual(["new", "new"]);
    expect(b.session.prompt).toBe("sad");
    expect(b.state.playing).toBe(true);
    await vi.advanceTimersByTimeAsync(2_000);
    await done;
    expect(b.modes().slice(0, 3)).toEqual(["new", "new", "new"]);
    expect(b.session.prompt).toBe("happy");
    expect(b.session.state).toBe("playing");
  });

  it("waits longer for a slow model the second time", async () => {
    const b = bench();
    b.replies.push(STALL);
    const done = b.session.compose("sad");
    await vi.advanceTimersByTimeAsync(7_000);
    b.state.writeMs = 12_000;
    await vi.advanceTimersByTimeAsync(14_000);
    await done;
    expect(b.calls.filter((c) => c.req.mode === "new")).toHaveLength(2);
    expect(b.session.state).toBe("playing");
  });

  it("gives up on an opening that never arrives", async () => {
    const b = bench();
    b.replies.push(STALL, STALL);
    const done = b.session.compose("sad");
    await vi.advanceTimersByTimeAsync(34_000);
    await done;
    expect(b.calls).toHaveLength(2);
    expect(b.session.state).toBe("error");
    expect(b.session.error).toMatchObject({ code: "network" });
  });

  it("asks once more when only the drums turn up, and takes a second drum solo as meant", async () => {
    const solo = answer([DRUMS(1), DRUMS(2)], KNOBS);
    const b = bench();
    b.replies.push(solo, opening());
    await b.session.compose("sad");
    expect(b.modes()).toEqual(["new", "new"]);
    expect(b.engine.play).toHaveBeenCalledTimes(1);
    expect(b.piano(2)).toEqual([69]);

    const c = bench();
    c.replies.push(solo, solo);
    await c.session.compose("just a drum solo");
    expect(c.engine.play).toHaveBeenCalledTimes(1);
    expect(c.session.state).toBe("playing");
  });

  it("asks once more when the answer breaks off before anything could be played", async () => {
    const b = bench();
    let first = true;
    async function* breaksOff(req: ComposeRequest) {
      if (first) {
        first = false;
        yield `${HEADER}, ${KNOBS}, [\n`;
        throw new TypeError("network error");
      }
      yield* req.mode === "new" ? opening() : section(req);
    }
    const session = new SongSession({ timeline: b.timeline, engine: b.engine, compose: breaksOff });
    await session.compose("sad");
    expect(session.state).toBe("playing");
    expect(b.bars()).toEqual([1, 2]);
    session.dispose();
  });

  it("writes on from the bars it has when the opening breaks off after the band started", async () => {
    const b = bench();
    let first = true;
    const asked: string[] = [];
    async function* breaksOff(req: ComposeRequest) {
      asked.push(`${req.mode} ${req.fromBar ?? ""}`);
      if (first) {
        first = false;
        yield* answer([...barLines(1), 'Chord("F", 2, 1, 4)'], KNOBS).slice(0, -1);
        throw new TypeError("network error");
      }
      yield* section(req);
    }
    const session = new SongSession({ timeline: b.timeline, engine: b.engine, compose: breaksOff });
    await session.compose("sad");
    b.state.beat = 0;
    await b.settle();
    expect(asked).toEqual(["new ", "next 2"]);
    expect(session.state).toBe("playing");
    expect(b.piano(2)).toEqual([69]);
    session.dispose();
  });

  it("says so when the request is refused", async () => {
    const b = bench();
    b.replies.push(refusal("quota"));
    await b.session.compose("sad");
    expect(b.calls).toHaveLength(1);
    expect(b.session.state).toBe("error");
    expect(b.session.error).toMatchObject({ code: "quota" });
  });

  it("drops the running request when another song is asked for", async () => {
    const b = bench();
    b.state.writeMs = 1000;
    const first = b.session.compose("sad");
    const second = b.session.compose("happy");
    expect(b.calls[0].signal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(1100);
    await Promise.all([first, second]);
    expect(b.session.prompt).toBe("happy");
  });

  it("keeps the current song playing, and being written, when a new one is refused", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.replies.push(refusal("quota"));
    await b.session.compose("happy");
    expect(b.engine.stop).toHaveBeenCalledTimes(1); // only the first song's clean start
    expect(b.session.state).toBe("playing");
    expect(b.session.notice).toMatchObject({ code: "quota" });
    await b.playTo(6);
    expect(b.modes().at(-1)).toBe("next 3-4");
    expect(b.calls.at(-1)!.req.prompt).toBe("sad");
  });
});

describe("writing while it plays", () => {
  it("does not write the next bars until the music left is nearly down to the time writing takes", async () => {
    const b = bench();
    await b.session.compose("sad");
    await b.playTo(-4); // 12 beats (6 s) left
    expect(b.modes()).toEqual(["new"]);
    await b.playTo(6); // 1 s left
    expect(b.modes()).toEqual(["new", "next 3-4"]);
    expect(b.bars()).toEqual([1, 2, 3, 4]);
    expect(b.session.header?.bars).toBe(4);
    expect(b.engine.setBars).toHaveBeenLastCalledWith(4);
  });

  it("asks earlier when the model turns out to be slow", async () => {
    const quick = bench();
    await quick.session.compose("sad");
    await quick.playTo(1); // 3.5 s left
    expect(quick.modes()).toHaveLength(1);

    const slow = bench();
    slow.state.writeMs = 5000;
    const done = slow.session.compose("sad");
    await vi.advanceTimersByTimeAsync(5100);
    await done;
    await slow.playTo(1);
    expect(slow.modes()).toHaveLength(2);
  });

  it("goes on for as long as nobody ends it, without a gap", async () => {
    const b = bench();
    await b.session.compose("sad");
    for (let beat = 0; beat < 400; beat += 1) await b.playTo(beat);
    expect(b.session.header!.bars).toBeGreaterThanOrEqual(100);
    expect(b.bars()).toEqual(Array.from({ length: b.session.header!.bars }, (_, i) => i + 1));
    expect(b.timeline.completeThroughBar).not.toBe(Infinity);
    // what the model is told about the song stays small
    expect(b.calls.at(-1)!.req.context!.length).toBeLessThan(5000);
    // and it is reminded of the opening when that is due back
    const at17 = b.calls.find((c) => c.req.fromBar === 17)!.req.context;
    expect(at17).toContain('Chord("Am", 1, 1, 4)');
    expect(at17).toContain('Chord("Am", 16, 1, 4)');
    expect(at17).not.toContain('Chord("Am", 9, 1, 4)');
  });

  it("keeps what it tells the model within bounds for a very busy song", async () => {
    const b = bench();
    const busy = (req: ComposeRequest) => {
      const lines: string[] = [];
      for (let bar = req.fromBar ?? 1; bar <= (req.toBar ?? 2); bar++)
        for (let i = 0; i < 64; i++) lines.push(`Note("piano", "${["C5", "D5", "E5", "G5"][i % 4]}", ${bar}, ${1 + Math.floor(i / 4) / 4}, 0.25, 0.8)`);
      return answer(lines);
    };
    b.replies.push(busy, ...Array.from({ length: 12 }, () => busy));
    await b.session.compose("a swarm");
    for (let beat = 0; beat < 80; beat += 1) await b.playTo(beat);
    const context = b.calls[10].req.context!;
    expect(context.length).toBeLessThanOrEqual(12_000);
    expect(context).toContain(`", ${b.calls[10].req.fromBar! - 1}, 1,`); // the bar just before always fits
  });

  it("tells the model where the controls stand at that moment", async () => {
    const b = bench();
    await b.session.compose("sad");
    useKnobStore.getState().setValue("loneliness", 90);
    useKnobStore.getState().setValue("let it resolve hopefully", 1);
    await b.playTo(6);
    expect(b.calls[1].req.knobs).toEqual([
      { label: "loneliness", value: 90 },
      { label: "let it resolve hopefully", value: 100 },
    ]);
  });

  it("puts the notes of a section on the timeline as they arrive, not when it is finished", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.state.hold = new Promise(() => {});
    await b.playTo(6);
    expect(b.piano(3)).toEqual([69]);
    expect(b.timeline.completeThroughBar).toBe(3); // bar 4 might still get more
  });

  it("shows what the model is writing, as it writes it", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.state.hold = new Promise(() => {});
    await b.playTo(6);
    expect(b.session.writing).toMatchObject({ fromBar: 3, toBar: 4, done: false });
    expect(b.session.writing!.text).toContain('Chord("Am", 3, 1, 4)');
  });

  it("asks again for a section that failed, then plays out with a notice when it keeps failing", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.replies.push(refusal("upstream"));
    await b.playTo(6);
    await vi.advanceTimersByTimeAsync(1500);
    expect(b.modes()).toEqual(["new", "next 3-4", "next 3-4"]);
    expect(b.session.notice).toBeUndefined();

    b.replies.push(refusal("upstream"), refusal("upstream"), refusal("upstream"));
    await b.playTo(14);
    await vi.advanceTimersByTimeAsync(5000);
    expect(b.modes()).toHaveLength(6);
    expect(b.session.notice).toMatchObject({ code: "upstream" });
    expect(b.session.live).toBe(false);
    expect(b.timeline.completeThroughBar).toBe(Infinity);
  });

  it("writes a bar again when its section broke off in the middle of it", async () => {
    const b = bench();
    let first = true;
    const asked: string[] = [];
    async function* breaksOff(req: ComposeRequest) {
      asked.push(`${req.mode} ${req.fromBar ?? ""}`);
      if (req.mode === "new") return yield* opening();
      if (first) {
        first = false;
        yield* answer([...barLines(3), 'Chord("F", 4, 1, 4)', 'Note("piano", "C6", 4, 1, 1)']).slice(0, -1);
        throw new TypeError("network error");
      }
      yield* section(req, "E5");
    }
    const session = new SongSession({ timeline: b.timeline, engine: b.engine, compose: breaksOff });
    await session.compose("sad");
    await b.playTo(6);
    await b.playTo(10);
    await vi.advanceTimersByTimeAsync(1500);
    expect(asked).toEqual(["new ", "next 3", "next 4"]);
    expect(b.piano(3)).toEqual([69]);
    expect(b.piano(4)).toEqual([76]); // the half-written bar is gone
    session.dispose();
  });

  it("asks again when the answer is for other bars than the ones it was asked for", async () => {
    for (const wrong of [1, 9]) {
      const b = bench();
      await b.session.compose("sad");
      b.replies.push(answer([...barLines(wrong), ...barLines(wrong + 1)]));
      await b.playTo(6);
      expect(b.timeline.completeThroughBar).toBe(2); // the band holds on instead of going quiet
      await vi.advanceTimersByTimeAsync(1500);
      expect(b.modes()).toEqual(["new", "next 3-4", "next 3-4"]);
      expect(b.bars()).toEqual([1, 2, 3, 4]);
      b.session.dispose();
    }
  });

  it("writes on from where a short answer stopped", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.replies.push(answer([...barLines(3), DRUMS(4)]));
    await b.playTo(6);
    expect(b.timeline.completeThroughBar).toBe(3);
    expect(b.session.header!.bars).toBe(3);
    await b.playTo(9.5);
    expect(b.modes().at(-1)).toBe("next 4-5");
    expect(b.piano(4)).toEqual([69]);
  });

  it("takes a note held over the next bar, and bars of drums alone, as written", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.replies.push(answer([...barLines(3), 'Note("bass", "E2", 3, 1, 8)']));
    await b.playTo(6);
    expect(b.timeline.completeThroughBar).toBe(4);
    b.replies.push(answer([DRUMS(5), DRUMS(6)]));
    await b.playTo(14);
    expect(b.timeline.completeThroughBar).toBe(6);
  });

  it("gives up on an answer that stalls, and asks again", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.replies.push(STALL);
    await b.playTo(6);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(b.calls[1].signal.aborted).toBe(true);
    expect(b.modes().length).toBeGreaterThan(2);
    expect(b.session.live).toBe(true);
    expect(b.timeline.completeThroughBar).toBeGreaterThan(2);
  });

  it("stops asking at once when the day's bars are used up", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.replies.push(refusal("quota"));
    await b.playTo(6);
    await vi.advanceTimersByTimeAsync(5000);
    expect(b.modes()).toEqual(["new", "next 3-4"]);
    expect(b.session.notice).toMatchObject({ code: "quota" });
    expect(b.session.live).toBe(false);
  });

  it("joins the band where it is when it has had to hold on past the missing bars", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.replies.push(refusal("upstream"));
    await b.playTo(7.5);
    b.state.beat = 13; // in bar 4 by now
    await vi.advanceTimersByTimeAsync(1500);
    expect(b.modes()[2]).toBe("next 5-6");
  });
});

describe("steering", () => {
  /** A song with bars 1-4 written and the band in bar 1. */
  async function playing() {
    const b = bench();
    await b.session.compose("sad");
    await b.playTo(6);
    b.state.beat = 1;
    return b;
  }

  it("writes the bars that are not close yet again when the listener says something", async () => {
    const b = await playing();
    b.replies.push((req) => section(req, "E5"));
    b.session.steer("now make it hopeful");
    await b.settle();
    const { req } = b.calls.at(-1)!;
    expect(req).toMatchObject({ mode: "next", direction: "now make it hopeful", prompt: "sad", fromBar: 2, toBar: 4 });
    expect([1, 2, 3, 4].map((bar) => b.piano(bar)[0])).toEqual([69, 76, 76, 76]);
  });

  it("is heeding a direction until its bars come back, then counts it heard once", async () => {
    const b = await playing();
    let finish!: () => void;
    b.state.hold = new Promise((r) => (finish = r));
    expect(b.session.heeding).toBe(false);
    b.session.steer("now make it hopeful");
    expect(b.session.heeding).toBe(true);
    await b.settle();
    expect(b.session.heeding).toBe(true);
    expect(b.session.heard).toBe(0);
    b.state.hold = null;
    finish();
    await b.settle();
    expect(b.session.heeding).toBe(false);
    expect(b.session.heard).toBe(1);

    // Later sections that follow the same direction are not heard again
    await b.playTo((b.session.header!.bars - 1) * 4 + 2);
    expect(b.session.heard).toBe(1);
  });

  it("stops heeding without hearing when the band can't answer", async () => {
    const b = await playing();
    b.replies.push(refusal("quota"));
    b.session.steer("now make it hopeful");
    await b.settle();
    expect(b.session.heeding).toBe(false);
    expect(b.session.heard).toBe(0);
    expect(b.session.notice).toMatchObject({ code: "quota" });
  });

  it("keeps following the direction in the sections after it", async () => {
    const b = await playing();
    b.session.steer("now make it hopeful");
    await b.settle();
    const asked = b.calls.length;
    await b.playTo((b.session.header!.bars - 1) * 4 + 2);
    expect(b.calls.length).toBeGreaterThan(asked);
    expect(b.calls.at(-1)!.req.direction).toBe("now make it hopeful");
  });

  it("waits 600 ms after the last knob release, and ignores a knob put back where it was", async () => {
    const b = await playing();
    const asked = b.calls.length;
    b.session.knobReleased();
    await vi.advanceTimersByTimeAsync(700);
    expect(b.calls).toHaveLength(asked);

    useKnobStore.getState().setValue("loneliness", 90);
    b.session.knobReleased();
    await vi.advanceTimersByTimeAsync(400);
    b.session.knobGrabbed();
    await vi.advanceTimersByTimeAsync(1000);
    expect(b.calls).toHaveLength(asked);
    b.session.knobReleased();
    await vi.advanceTimersByTimeAsync(700);
    expect(b.calls).toHaveLength(asked + 1);
    expect(b.calls.at(-1)!.req.knobs![0].value).toBe(90);
  });

  it("starts a request over when nothing of it has arrived yet", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.state.writeMs = 500;
    await b.playTo(6);
    b.session.steer("faster");
    expect(b.calls[1].signal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(600);
    expect(b.calls[2].req).toMatchObject({ direction: "faster", fromBar: 3, toBar: 4 });
    expect(b.bars()).toEqual([1, 2, 3, 4]);
  });

  it("lets a request finish when there is no time left to start it over, however often the listener speaks", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.state.writeMs = 1200;
    await b.playTo(6.5);
    for (const beat of [7.2, 8.4]) {
      b.state.beat = beat;
      b.session.steer(`again at ${beat}`);
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(b.modes()).toEqual(["new", "next 3-4"]);
    await vi.advanceTimersByTimeAsync(300);
    expect(b.bars()).toEqual([1, 2, 3, 4]);
    await b.playTo(13);
    expect(b.calls.at(-1)!.req.direction).toBe("again at 8.4");
  });

  it("drops the instruments the new bars leave out", async () => {
    const b = await playing();
    b.replies.push((req) => answer(Array.from({ length: req.toBar! - req.fromBar! + 1 }, (_, i) => `Chord("Bb", ${req.fromBar! + i}, 1, 4)`)));
    b.session.steer("only guitar");
    await b.settle();
    const heard = (bar: number) => [...new Set(b.timeline.window((bar - 1) * 4, bar * 4).map((e) => e.instrument))].sort();
    expect(heard(1)).toEqual(["bass", "drums", "guitar", "piano"]);
    expect([2, 3, 4].map(heard)).toEqual([["guitar"], ["guitar"], ["guitar"]]);
  });

  it("keeps the written bars when the replacement fails", async () => {
    const b = await playing();
    const before = b.timeline.all().length;
    b.replies.push(refusal("upstream"));
    b.session.steer("faster");
    await b.settle();
    expect(b.timeline.all()).toHaveLength(before);
    expect(b.session.live).toBe(true);
  });
});

describe("ending a song", () => {
  it("writes a two-bar ending and lets it play out", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.session.end();
    await b.settle();
    expect(b.modes()).toEqual(["new", "ending 3-4"]);
    expect(b.session.live).toBe(false);
    expect(b.session.ending).toBe(true);
    expect(b.timeline.completeThroughBar).toBe(Infinity);
    expect(b.engine.setBars).toHaveBeenLastCalledWith(4);
    await b.playTo(14);
    expect(b.calls).toHaveLength(2);
  });

  it("lets the section being written finish before the ending", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.state.writeMs = 500;
    await b.playTo(6);
    b.session.end();
    await vi.advanceTimersByTimeAsync(1500);
    expect(b.modes()).toEqual(["new", "next 3-4", "ending 5-6"]);
  });

  it("stops at once when asked twice", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.state.writeMs = 5000;
    b.session.end();
    await b.settle();
    b.session.stopNow();
    expect(b.calls[1].signal.aborted).toBe(true);
    expect(b.state.playing).toBe(false);
    expect(b.session.live).toBe(false);
    await vi.advanceTimersByTimeAsync(6000);
    expect(b.calls).toHaveLength(2);
  });

  it("writes on right away when asked to keep going after being stopped", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.session.end();
    await b.settle();
    b.session.stopNow();
    expect(b.engine.stop).toHaveBeenLastCalledWith("end");
    const asked = b.calls.length;
    b.session.continue();
    await b.settle();
    expect(b.calls.length).toBeGreaterThan(asked);
    expect(b.modes().at(-1)).toMatch(/^next/);
    expect(b.state.playing).toBe(true);
  });

  it("writes on from the end when asked to keep going, led in by the last bar", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.session.end();
    await b.settle();
    b.state.playing = false; // it has ended
    b.state.beat = 16.5;
    b.session.continue();
    await b.settle();
    expect(b.modes().at(-1)).toBe("next 5-6");
    expect(b.engine.play).toHaveBeenCalledTimes(2);
    expect(b.engine.play).toHaveBeenLastCalledWith(b.timeline, b.session.header, 12);
    expect(b.session.live).toBe(true);
    expect(b.session.ending).toBe(false);
  });

  it("stops writing when the page goes away", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.session.dispose();
    await b.playTo(7);
    expect(b.calls).toHaveLength(1);
  });
});

describe("the band", () => {
  const band = () => useBandStore.getState();
  const cast = (players: string) => answer([...barLines(1), ...barLines(2)], KNOBS.replace("[", `[ ${players},`));

  it("is cast by the AI before the first note, and a chair it leaves out keeps its usual instrument", async () => {
    const b = bench();
    b.replies.push(cast('Player("music box"), Player("harp")'));
    const atPlay: unknown[] = [];
    b.engine.play.mockImplementation(() => void atPlay.push(band().cast));
    await b.session.compose("a lullaby");
    expect(atPlay).toEqual([{ ...DEFAULT_CAST, piano: "music box", guitar: "harp" }]);
    expect(useKnobStore.getState().knobs).toHaveLength(2);
  });

  it("keeps what the listener picks while the opening is still being written", async () => {
    const b = bench();
    let finish!: () => void;
    b.state.hold = new Promise((r) => (finish = r));
    b.replies.push(cast('Player("music box")'));
    const done = b.session.compose("a lullaby");
    await b.settle();
    band().setSound("violin");
    finish();
    await done;
    expect(band().cast.piano).toBe("violin");
  });

  it("starts each song with a new band", async () => {
    const b = bench();
    await b.session.compose("sad");
    band().setSound("violin");
    band().setOut("drums", true);
    band().setNote("bass", "busier");
    await b.session.compose("happy");
    expect(band()).toMatchObject({ cast: DEFAULT_CAST, out: [], notes: {} });
  });

  it("is described to the AI with every section", async () => {
    const b = bench();
    b.replies.push(cast('Player("violin"), Player("brushes")'));
    await b.session.compose("sad");
    band().setNote("piano", "simpler");
    await b.playTo(6);
    expect(b.calls[1].req.band).toEqual([
      { sound: "violin", note: "simpler" },
      { sound: "acoustic guitar" },
      { sound: "electric bass" },
      { sound: "brushes" },
    ]);
  });

  it("has the coming bars written again after a player is asked for something, and only then", async () => {
    const b = bench();
    await b.session.compose("sad");
    await b.playTo(6); // bars 3-4 are written
    await b.playTo(6.5);
    b.session.bandChanged();
    await vi.advanceTimersByTimeAsync(700);
    expect(b.calls).toHaveLength(2); // nothing was asked
    band().setNote("bass", "busier");
    b.session.bandChanged();
    await vi.advanceTimersByTimeAsync(700);
    expect(b.calls).toHaveLength(3);
    expect(b.calls[2].req.band![2]).toEqual({ sound: "electric bass", note: "busier" });
  });

  it("is not changed by the AI on its own later in the song", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.replies.push((req) => {
      const lines = section(req);
      return [lines[0].replace("[],", '[Player("violin")],'), ...lines.slice(1)];
    });
    await b.playTo(6);
    expect(b.bars()).toEqual([1, 2, 3, 4]);
    expect(band().cast).toEqual(DEFAULT_CAST);
  });
});

describe("a tape", () => {
  const onTape = (): SharedTape => ({
    ...tape(),
    direction: "slower now",
    program: tape().program.replace("[", '[Player("violin"), '),
    desk: { trims: { ...NO_TRIMS, space: 0.5 }, out: ["drums"], notes: { bass: "simpler" }, volumes: { ...USUAL_VOLUMES, drums: 1.2 } },
  });

  it("brings the whole song and the desk back without asking for anything, and waits to be played", async () => {
    const b = bench();
    expect(b.session.load(onTape(), "t1")).toBe(true);
    expect(b.session).toMatchObject({ state: "playing", live: false, onTape: true, tapeId: "t1", prompt: "a sad, lonely melody", direction: "slower now" });
    expect(b.session.header).toMatchObject({ title: "Empty Rooms", bars: 8 });
    expect(b.timeline.completeThroughBar).toBe(Infinity);
    expect(b.bars()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(useKnobStore.getState().knobs.map((k) => k.label)).toContain("loneliness");
    expect(useTrimStore.getState().trims.space).toBe(0.5);
    expect(useBandStore.getState()).toMatchObject({ cast: { ...DEFAULT_CAST, piano: "violin" }, out: ["drums"], notes: { bass: "simpler" }, volumes: { drums: 1.2 } });
    expect(b.session.source).toContain('Player("violin")');
    expect(b.session.source).not.toContain("Note("); // the desk draws no notes
    expect(b.engine.play).not.toHaveBeenCalled();
    b.session.play();
    await b.playTo(30);
    expect(b.engine.play).toHaveBeenCalledTimes(1);
    expect(b.calls).toHaveLength(0);
  });

  it("is carried on from its last bar, by an AI that knows what was played", async () => {
    const b = bench();
    b.session.load(onTape(), "t1");
    b.session.play();
    await b.playTo(32);
    b.state.playing = false;
    b.session.continue();
    await b.settle();
    expect(b.calls[0].req).toMatchObject({ mode: "next", fromBar: 9, prompt: "a sad, lonely melody", direction: "slower now" });
    expect(b.calls[0].req.context).toContain("Chords just played, by bar: 1 ");
    expect(b.session).toMatchObject({ live: true, onTape: false, tapeId: "t1" });
    expect(b.session.header!.bars).toBeGreaterThan(8);
  });

  it("is not touched by what the last song's requests still bring", async () => {
    const b = bench();
    let late!: () => void;
    b.state.hold = new Promise((r) => (late = r));
    void b.session.compose("loud");
    await b.settle();
    b.session.load(onTape(), "t1");
    expect(b.calls[0].signal.aborted).toBe(true);
    const notes = b.timeline.all().length;
    late();
    await b.settle();
    expect(b.timeline.all()).toHaveLength(notes);
    expect(b.session).toMatchObject({ state: "playing", prompt: "a sad, lonely melody", live: false });
    expect(b.session.error).toBeUndefined();
  });

  it("stops the section being written for the song before it", async () => {
    const b = bench();
    b.replies.push(opening(), STALL);
    await b.session.compose("loud");
    await b.playTo(6);
    const asked = b.calls.length;
    expect(b.modes().at(-1)).toMatch(/^next/);
    b.session.load(onTape(), "t1");
    expect(b.calls.at(-1)!.signal.aborted).toBe(true);
    await b.playTo(30);
    expect(b.calls).toHaveLength(asked);
    expect(b.session.header!.bars).toBe(8);
  });

  it("leaves the song alone when it can't be read", async () => {
    const b = bench();
    await b.session.compose("loud");
    const { tapeId, header } = b.session;
    expect(b.session.load({ ...onTape(), program: "root = Song(" }, "t1")).toBe(false);
    expect(b.session).toMatchObject({ tapeId, header, prompt: "loud", live: true });
    expect(b.engine.stop).toHaveBeenCalledTimes(1); // only when it began
  });

  it("is a new one for every song", async () => {
    const b = bench();
    await b.session.compose("one");
    const first = b.session.tapeId;
    await b.session.compose("two");
    expect(b.session.tapeId).not.toBe(first);
    expect(b.session.onTape).toBe(false);
  });

  it("is what load() takes back: the song as far as it is written, and the desk as it stands", async () => {
    const b = bench();
    expect(b.session.record()).toBeNull();
    await b.session.compose("loud");
    useTrimStore.getState().setTrim("space", 1);
    useBandStore.getState().setSound("violin");
    useBandStore.getState().setOut("drums", true);
    const recorded = b.session.record()!;
    expect(recorded).toMatchObject({ v: 1, prompt: "loud", desk: { trims: { space: 1 }, out: ["drums"] } });
    const played = b.timeline.all().filter((e) => !e.filler).map((e) => e.id).sort();
    const again = bench();
    expect(again.session.load(recorded, "t2")).toBe(true);
    expect(again.timeline.all().map((e) => e.id).sort()).toEqual(played);
    expect(useBandStore.getState().cast).toEqual({ ...DEFAULT_CAST, ...castFrom(["violin"]) });
    expect(again.session.header!.bars).toBe(2);
  });

  it("leaves out bars that are still being written", async () => {
    const b = bench();
    await b.session.compose("loud");
    b.state.hold = new Promise(() => {});
    b.replies.push(answer([...barLines(3), DRUMS(4)]));
    await b.playTo(6);
    expect(b.bars()).toEqual([1, 2, 3, 4]);
    const again = bench();
    again.session.load(b.session.record()!, "t2");
    expect(again.bars()).toEqual([1, 2, 3]);
  });
});

describe("the desk grows", () => {
  const withControls = (controls: string, req: ComposeRequest, note = "E5") => {
    const lines = section(req, note);
    return [lines[0].replace("[],", `[${controls}],`), ...lines.slice(1)];
  };

  async function playing() {
    const b = bench();
    await b.session.compose("sad");
    await b.playTo(6);
    b.state.beat = 1;
    return b;
  }

  it("adopts a new knob as soon as its line streams, before notes, and only on the fresh answer", async () => {
    const b = await playing();
    let finish!: () => void;
    b.state.hold = new Promise((r) => (finish = r));
    b.replies.push((req) => [
      `root = Song("Empty Rooms", 70, "A", "minor", ${req.toBar! - req.fromBar! + 1}, [\n  Knob("rain", "rain:+,brightness:-", 60)\n], [\n`,
      `${barLines(req.fromBar!).join(",\n")}\n])\n`,
    ]);
    b.session.steer("make it rain");
    expect(b.session.heeding).toBe(true);
    await b.settle();
    // Adopted before finishing or notes arrive, and that is the band having heard
    expect(useKnobStore.getState().knobs.map((k) => k.label)).toContain("rain");
    expect(b.session.heeding).toBe(false);
    expect(b.session.heard).toBe(1);
    expect(b.session.source).toContain('Knob("rain", "rain:+,brightness:-", 60)');
    expect(b.session.newControls).toEqual(["rain"]);
    expect(b.calls.at(-1)!.req.fresh).toBe(true);
    finish();
    await b.settle();
    expect(b.session.heard).toBe(1);

    // No extra request follows from the new knob's starting value
    const askedAfter = b.calls.length;
    await vi.advanceTimersByTimeAsync(1000);
    expect(b.calls).toHaveLength(askedAfter);

    // Next section is not fresh and ignores knobs/players in its answer
    b.replies.push((req) => withControls('Player("violin"), Knob("rogue", "space:+", 80)', req));
    await b.playTo(b.session.header!.bars * 4 - 2);
    expect(b.calls.at(-1)!.req.fresh).toBeFalsy();
    expect(useKnobStore.getState().knobs.map((k) => k.label)).not.toContain("rogue");
    expect(useBandStore.getState().cast.piano).toBe("upright piano");
  });

  it("lets a control the listener asked for change the tempo at once", async () => {
    const b = await playing();
    b.replies.push((req) => withControls('Knob("rush", "tempo:+", 80)', req));
    b.session.steer("faster");
    await b.settle();
    expect(liveHeader(b.session.header!, deskMix()).bpm).toBe(148);
  });

  it("adopts at most one control when a fresh answer breaks off after the knob and is retried", async () => {
    const b = await playing();
    b.replies.push(
      ['root = Song("Empty Rooms", 70, "A", "minor", 2, [\n  Knob("rain", "rain:+,brightness:-", 60)\n], [\n'],
      (req) => withControls('Knob("rainfall", "rain:+", 70)', req),
    );
    b.session.steer("make it rain");
    await b.settle();
    await vi.advanceTimersByTimeAsync(1500);
    const added = useKnobStore.getState().knobs.filter((k) => k.added);
    expect(added.map((k) => k.label)).toEqual(["rain"]);
  });

  it("still marks a second direction fresh when given while the first is being written", async () => {
    const b = bench();
    await b.session.compose("sad");
    b.state.writeMs = 800;
    await b.playTo(6);
    b.replies.push(
      (req) => withControls('Knob("rain", "rain:+", 60)', req),
      (req) => withControls('Knob("vinyl", "crackle:+", 50)', req),
    );
    b.session.steer("make it rain");
    await vi.advanceTimersByTimeAsync(200);
    // First answer already landed or in-flight; send a second direction
    b.session.steer("old vinyl record");
    await vi.advanceTimersByTimeAsync(2000);
    expect(b.calls.some((c) => c.req.direction === "old vinyl record" && c.req.fresh === true)).toBe(true);
    expect(useKnobStore.getState().knobs.map((k) => k.label)).toContain("vinyl");
  });

  it("changes a player in a fresh answer and updates the desk source", async () => {
    const b = await playing();
    b.replies.push((req) => withControls('Player("violin")', req));
    b.session.steer("swap the piano for a violin");
    await b.settle();
    expect(useBandStore.getState().cast.piano).toBe("violin");
    expect(b.session.source).toContain('Player("violin")');
  });

  const EDM_BAND = ["upright piano", "electric guitar", "synth bass", "drum machine"] as const;
  const EDM_PLAYERS = EDM_BAND.map((s) => `Player("${s}")`).join(", ");
  const EDM_KNOBS = 'Knob("build-up", "density:+", 70), Knob("bass drop", "loudness:+", 60), Toggle("neon lights", "brightness:+", true)';
  const labels = () => useKnobStore.getState().knobs.map((k) => k.label);

  it("changes the whole band and every control when the song switches style", async () => {
    const b = await playing();
    useKnobStore.getState().addKnobs([{ kind: "knob", label: "rain", value: 60, levers: [] }]);
    b.replies.push((req) => withControls(`${EDM_PLAYERS}, ${EDM_KNOBS}`, req));
    b.session.steer("switch to EDM");
    await b.settle();
    expect(labels()).toEqual(["build-up", "bass drop", "neon lights"]);
    expect(useKnobStore.getState().knobs.some((k) => k.added)).toBe(false);
    expect(useBandStore.getState().cast).toEqual(castFrom(EDM_BAND));
    expect(b.session.newControls).toEqual(["build-up", "bass drop", "neon lights"]);
    expect(b.session.source).toContain('Knob("build-up"');
    expect(b.session.source).not.toContain("loneliness");

    // The bars after it are written for the new desk, and can't change it.
    b.replies.push((req) => withControls(`${EDM_PLAYERS}, Knob("rogue", "space:+", 80)`, req));
    await b.playTo(b.session.header!.bars * 4 - 2);
    expect(b.calls.at(-1)!.req.fresh).toBeFalsy();
    expect(b.calls.at(-1)!.req.knobs!.map((k) => k.label)).toEqual(["build-up", "bass drop", "neon lights"]);
    expect(labels()).not.toContain("rogue");
  });

  it("remembers the last three things the listener said, and forgets them with a new song", async () => {
    const b = await playing();
    for (const said of ["louder", "switch to EDM", "make it rain", "more bass"]) {
      b.session.steer(said);
      await b.settle();
    }
    expect(b.calls.at(-1)!.req).toMatchObject({ direction: "more bass", earlier: ["switch to EDM", "make it rain"] });
    await b.playTo(b.session.header!.bars * 4 - 2);
    expect(b.calls.at(-1)!.req).toMatchObject({ direction: "more bass", earlier: ["switch to EDM", "make it rain"] });

    b.state.beat = 0;
    await b.session.compose("happy");
    await b.playTo(6);
    expect(b.calls.at(-1)!.req.mode).toBe("next");
    expect(b.calls.at(-1)!.req.direction).toBeUndefined();
    expect(b.calls.at(-1)!.req.earlier).toBeUndefined();
  });

  it("keeps the controls when all four players change but no controls are written", async () => {
    const b = await playing();
    b.replies.push((req) => withControls(EDM_PLAYERS, req));
    b.session.steer("give everyone something electric");
    await b.settle();
    expect(labels()).toEqual(["loneliness", "let it resolve hopefully"]);
    expect(useBandStore.getState().cast).toEqual(castFrom(EDM_BAND));
  });

  it("leaves the desk alone when a switch breaks off before its controls are all there, and asks again", async () => {
    const b = await playing();
    b.replies.push([`root = Song("Empty Rooms", 70, "A", "minor", 2, [\n  ${EDM_PLAYERS},\n  Knob("half a desk", "density:+", 70),\n`]);
    b.session.steer("switch to EDM");
    await b.settle();
    expect(labels()).toEqual(["loneliness", "let it resolve hopefully"]);
    expect(useBandStore.getState().cast).toEqual(DEFAULT_CAST);

    b.replies.push((req) => withControls(`${EDM_PLAYERS}, ${EDM_KNOBS}`, req));
    await vi.advanceTimersByTimeAsync(1000);
    await b.playTo(b.session.header!.bars * 4 - 2);
    expect(b.calls.at(-1)!.req.fresh).toBe(true);
    expect(labels()).toEqual(["build-up", "bass drop", "neon lights"]);
  });

  it("keeps room for a new control on a reloaded tape that already had five controls with two added", async () => {
    const b = await playing();
    useKnobStore.getState().setKnobs([
      { kind: "knob", label: "a", value: 50, levers: [] },
      { kind: "knob", label: "b", value: 50, levers: [] },
      { kind: "knob", label: "c", value: 50, levers: [] },
    ]);
    useKnobStore.getState().addKnobs([
      { kind: "knob", label: "rain", value: 60, levers: [] },
      { kind: "knob", label: "vinyl", value: 40, levers: [] },
    ]);
    const saved = b.session.record()!;
    expect(saved.desk.added).toEqual(["rain", "vinyl"]);

    const again = bench();
    expect(again.session.load(saved, "t5")).toBe(true);
    again.replies.push((req) => withControls('Knob("thunder", "loudness:+", 75)', req));
    again.session.continue();
    await again.settle();
    again.session.steer("add thunder");
    await again.settle();
    expect(useKnobStore.getState().knobs.map((k) => k.label)).toEqual(["a", "b", "c", "vinyl", "thunder"]);
  });

  it("caps opening controls at five and truncates overlong labels so tapes always validate", async () => {
    const b = bench();
    const many = [1, 2, 3, 4, 5, 6].map((i) => `Knob("${"k".repeat(95)}${i}", "space:+", 50)`).join(", ");
    b.replies.push(answer([...barLines(1), ...barLines(2)], `[${many}]`));
    await b.session.compose("many knobs");
    const knobs = useKnobStore.getState().knobs;
    expect(knobs).toHaveLength(5);
    expect(knobs.every((k) => k.label.length <= 80)).toBe(true);
  });
});
