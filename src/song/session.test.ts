import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sadExample } from "@/lang/fixtures/sad";
import { parseProgram, streamBar } from "@/lang/parse";
import type { ComposeRequest } from "@/lang/prompt";
import { useKnobStore } from "@/levers/knobStore";
import { expandAll } from "@/music/expand";
import { Timeline } from "@/music/timeline";
import { SongSession, type PlaybackEngine } from "./session";

function chunked(text: string, n: number): string[] {
  const size = Math.ceil(text.length / n);
  return Array.from({ length: n }, (_, i) => text.slice(i * size, (i + 1) * size)).filter(Boolean);
}

function fakeEngine() {
  return {
    play: vi.fn(),
    stop: vi.fn(),
    nowBeat: vi.fn(() => 0),
    bpm: vi.fn(() => 70),
    isPlaying: vi.fn(() => true),
    setBars: vi.fn(),
  } satisfies PlaybackEngine;
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("SongSession.compose", () => {
  beforeEach(() => useKnobStore.getState().setKnobs([]));

  it("streams the program onto the timeline and starts playback once bar 1 is complete", async () => {
    const chunks = chunked(sadExample, 30);
    let yielded = 0;
    let yieldedAtPlay = -1;
    const engine = fakeEngine();
    engine.play.mockImplementation(() => {
      yieldedAtPlay = yielded;
    });
    async function* compose() {
      for (const c of chunks) {
        yielded++;
        yield c;
      }
    }
    const timeline = new Timeline();
    const session = new SongSession({ timeline, engine, compose });
    await session.compose("sad");

    // the first chunk after which a part in bar 2 is parsed
    let text = "";
    let expected = -1;
    for (let i = 0; i < chunks.length; i++) {
      text += chunks[i];
      if (streamBar(parseProgram(text, false)) >= 2) {
        expected = i + 1;
        break;
      }
    }
    expect(engine.play).toHaveBeenCalledTimes(1);
    expect(yieldedAtPlay).toBe(expected);
    expect(timeline.all().length).toBe(expandAll(parseProgram(sadExample, true)).length);
    expect(timeline.completeThroughBar).toBe(Infinity);
    expect(useKnobStore.getState().knobs).toHaveLength(2);
    expect(session.header).toMatchObject({ title: "Empty Rooms", bars: 8 });
    expect(session.state).toBe("playing");
  });

  it("aborts the running stream when a new song is composed", async () => {
    const signals: AbortSignal[] = [];
    async function* compose(_req: ComposeRequest, signal: AbortSignal) {
      signals.push(signal);
      for (const c of chunked(sadExample, 30)) {
        await tick();
        if (signal.aborted) return;
        yield c;
      }
    }
    const session = new SongSession({ timeline: new Timeline(), engine: fakeEngine(), compose });
    const first = session.compose("sad");
    await tick();
    await tick();
    const second = session.compose("happy");
    expect(signals[0].aborted).toBe(true);
    await Promise.all([first, second]);
    expect(signals[1].aborted).toBe(false);
    expect(session.source).toBe(sadExample);
  });

  it("does not call bars finished while parts for them may still be coming", async () => {
    const timeline = new Timeline();
    const marks: number[] = [];
    async function* compose() {
      yield 'root = Song("t", 90, "C", "major", 4, [], [\n';
      for (const line of ['Chord("C", 1, 1, 4)', 'Chord("F", 2, 1, 4)', 'Chord("G", 3, 1, 4)', 'Note("bass", "C2", 1, 1, 4)']) {
        yield `  ${line},\n`;
        marks.push(timeline.completeThroughBar);
      }
    }
    const session = new SongSession({ timeline, engine: fakeEngine(), compose });
    await session.compose("sad");
    // after the chord for bar 3 bars 1-2 look done; the bass going back to bar 1 shows they were not
    expect(marks).toEqual([0, 1, 2, 0]);
  });

  it("leaves out parts written past the song's last bar", async () => {
    async function* compose() {
      yield program(['Chord("Am", 1, 1, 4)', 'Chord("F", 8, 1, 4)', 'Note("piano", "A4", 9, 1, 1)', 'Note("piano", "A4", 200, 1, 1)']);
    }
    const timeline = new Timeline();
    const session = new SongSession({ timeline, engine: fakeEngine(), compose });
    await session.compose("sad");
    expect(timeline.all().some((e) => e.instrument === "piano")).toBe(false);
    expect(timeline.all().some((e) => e.startBeat >= 28)).toBe(true);
  });

  it("surfaces compose errors without throwing", async () => {
    async function* compose(): AsyncGenerator<string> {
      throw Object.assign(new Error("nope"), { status: 429, code: "quota" });
    }
    const session = new SongSession({ timeline: new Timeline(), engine: fakeEngine(), compose });
    await session.compose("sad");
    expect(session.state).toBe("error");
    expect(session.error).toMatchObject({ code: "quota" });
  });
});

function program(lines: string[]): string {
  return `root = Song("Empty Rooms", 70, "A", "minor", 8, [], [\n${lines.map((l) => `  ${l},`).join("\n")}\n])\n`;
}

describe("SongSession.compose when only the drums turn up", () => {
  const drumsOnly = program(['DrumPattern(1, 8, "x...x...x...x...", "....x.......x...", "x.x.x.x.x.x.x.x.")']);

  function setup(replies: (string | Error)[]) {
    const prompts: string[] = [];
    async function* compose(req: ComposeRequest) {
      prompts.push(req.prompt);
      const reply = replies.shift()!;
      if (reply instanceof Error) throw reply;
      yield* chunked(reply, 10);
    }
    const engine = fakeEngine();
    const timeline = new Timeline();
    return { prompts, engine, timeline, session: new SongSession({ timeline, engine, compose }) };
  }

  it("asks once more instead of playing them alone", async () => {
    const { prompts, engine, timeline, session } = setup([drumsOnly, sadExample]);
    await session.compose("sad");
    expect(prompts).toEqual(["sad", "sad"]);
    expect(engine.play).toHaveBeenCalledTimes(1);
    expect(timeline.all().length).toBe(expandAll(parseProgram(sadExample, true)).length);
    expect(session.source).toBe(sadExample);
    expect(session.state).toBe("playing");
    expect(useKnobStore.getState().knobs).toHaveLength(2);
  });

  it("plays them if that is what comes back twice (the listener may have asked for drums)", async () => {
    const { prompts, engine, session } = setup([drumsOnly, drumsOnly]);
    await session.compose("just a drum solo");
    expect(prompts).toHaveLength(2);
    expect(engine.play).toHaveBeenCalledTimes(1);
    expect(session.state).toBe("playing");
  });

  it("shows the error when the second request is refused", async () => {
    const { engine, session } = setup([drumsOnly, Object.assign(new Error("Free songs used up"), { status: 429, code: "quota" })]);
    await session.compose("sad");
    expect(engine.play).not.toHaveBeenCalled();
    expect(session.state).toBe("error");
    expect(session.error).toMatchObject({ code: "quota" });
    expect(session.retryPrompt).toBe("sad");
  });
});

describe("SongSession.compose failures", () => {
  it("keeps the current song playing when a new compose is refused", async () => {
    let refuse = false;
    async function* compose() {
      if (refuse) throw Object.assign(new Error("Free songs used up"), { status: 429, code: "quota" });
      yield sadExample;
    }
    const engine = fakeEngine();
    const timeline = new Timeline();
    const session = new SongSession({ timeline, engine, compose });
    await session.compose("sad");
    const events = timeline.all().length;
    refuse = true;
    await session.compose("happy");
    expect(engine.stop).toHaveBeenCalledTimes(1); // only the first compose's reset
    expect(timeline.all()).toHaveLength(events);
    expect(session.state).toBe("playing");
    expect(session.header?.title).toBe("Empty Rooms");
    expect(session.notice).toMatchObject({ code: "quota" });
    expect(useKnobStore.getState().knobs).toHaveLength(2);
  });
});

describe("SongSession.compose broken streams", () => {
  beforeEach(() => useKnobStore.getState().setKnobs([]));
  const firstBars = sadExample.slice(0, sadExample.indexOf('  Chord("G", 4'));

  it("lets the song play out when the stream drops after playback started", async () => {
    async function* compose() {
      yield firstBars;
      throw new TypeError("network error");
    }
    const timeline = new Timeline();
    const engine = fakeEngine();
    const session = new SongSession({ timeline, engine, compose });
    await session.compose("sad");
    expect(engine.play).toHaveBeenCalledTimes(1);
    expect(session.state).toBe("playing");
    expect(timeline.completeThroughBar).toBe(Infinity);
    expect(session.notice).toMatchObject({ code: "network", message: "The connection to the band dropped. Try again." });
  });

  it("lets the streaming song play out when the next compose is refused", async () => {
    async function* compose(req: ComposeRequest, signal: AbortSignal) {
      if (req.prompt === "happy") throw Object.assign(new Error("Free songs used up"), { status: 429, code: "quota" });
      yield firstBars;
      await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve()));
    }
    const timeline = new Timeline();
    const engine = fakeEngine();
    const session = new SongSession({ timeline, engine, compose });
    const first = session.compose("sad");
    while (engine.play.mock.calls.length === 0) await tick();
    await session.compose("happy");
    await first;
    expect(session.state).toBe("playing");
    expect(timeline.completeThroughBar).toBe(Infinity);
    expect(session.notice).toMatchObject({ code: "quota" });
  });
});

describe("SongSession.rewrite and continue", () => {
  let calls: { req: ComposeRequest; signal: AbortSignal }[];
  let replies: string[][];
  let gate: Promise<void>;
  let engine: ReturnType<typeof fakeEngine>;
  let timeline: Timeline;
  let session: SongSession;

  async function* compose(req: ComposeRequest, signal: AbortSignal) {
    calls.push({ req, signal });
    if (req.mode === "new") {
      yield sadExample;
      return;
    }
    const chunks = replies.shift() ?? [];
    if (chunks[0] === "!fail") throw Object.assign(new Error("Too many rewrites"), { status: 429, code: "quota" });
    for (let i = 0; i < chunks.length; i++) {
      if (i === chunks.length - 1) await gate;
      if (signal.aborted) return;
      yield chunks[i];
    }
  }

  beforeEach(async () => {
    vi.useRealTimers();
    calls = [];
    replies = [];
    gate = Promise.resolve();
    engine = fakeEngine();
    timeline = new Timeline();
    session = new SongSession({ timeline, engine, compose });
    await session.compose("sad");
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces releases: one rewrite, 600 ms after the last release", async () => {
    replies.push([program(['Note("piano", "C5", 5, 1, 1)'])]);
    useKnobStore.getState().setValue("loneliness", 60);
    session.rewrite();
    await vi.advanceTimersByTimeAsync(300);
    session.rewrite();
    await vi.advanceTimersByTimeAsync(599);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toHaveLength(2);
    const req = calls[1].req;
    expect(req).toMatchObject({ mode: "rewrite", prompt: "sad", fromBar: 2, toBar: 8 });
    expect(req.knobs).toEqual([
      { label: "loneliness", value: 60 },
      { label: "let it resolve hopefully", value: 0 },
    ]);
    expect(req.context).toContain("Empty Rooms");
  });

  it("rewrites the whole song during the silent bar before it starts", async () => {
    engine.nowBeat.mockReturnValue(-4);
    replies.push([program(['Note("piano", "C5", 5, 1, 1)'])]);
    useKnobStore.getState().setValue("loneliness", 60);
    session.rewrite();
    await vi.advanceTimersByTimeAsync(600);
    expect(calls[1].req).toMatchObject({ fromBar: 1, toBar: 8 });
  });

  it("rewrites the whole song once it has ended, ready to be played again", async () => {
    engine.isPlaying.mockReturnValue(false);
    engine.nowBeat.mockReturnValue(32.5); // where the last take stopped
    replies.push([program(['Note("piano", "C5", 5, 1, 1)'])]);
    useKnobStore.getState().setValue("loneliness", 60);
    session.rewrite();
    await vi.advanceTimersByTimeAsync(600);
    expect(calls[1].req).toMatchObject({ fromBar: 1, toBar: 8 });
  });

  it("does not rewrite when the knobs end up where the song already has them", async () => {
    session.rewrite(); // a tap: grabbed and let go without turning
    await vi.advanceTimersByTimeAsync(600);
    useKnobStore.getState().setValue("loneliness", 60);
    useKnobStore.getState().setValue("loneliness", 40); // turned and brought back
    session.rewrite();
    await vi.advanceTimersByTimeAsync(600);
    expect(calls).toHaveLength(1);
  });

  it("holds off the pending rewrite while a control is grabbed again", async () => {
    replies.push([program(['Note("piano", "C5", 5, 1, 1)'])]);
    useKnobStore.getState().setValue("loneliness", 60);
    session.rewrite();
    await vi.advanceTimersByTimeAsync(400);
    session.holdRewrite();
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls).toHaveLength(1);
    session.rewrite(); // let go without turning further: the earlier turn still counts
    await vi.advanceTimersByTimeAsync(600);
    expect(calls).toHaveLength(2);
  });

  it("stops a stale rewrite as soon as the knobs change again", async () => {
    gate = new Promise(() => {});
    replies.push([program(['Note("piano", "C6", 5, 1, 1)']).slice(0, -3), "\n])\n"]);
    useKnobStore.getState().setValue("loneliness", 60);
    session.rewrite();
    await vi.advanceTimersByTimeAsync(600);
    useKnobStore.getState().setValue("loneliness", 80);
    session.rewrite();
    expect(calls[1].signal.aborted).toBe(true);
  });

  it("retries a failed rewrite with the same knobs", async () => {
    replies.push(["!fail"], [program(['Note("piano", "C5", 5, 1, 1)'])]);
    useKnobStore.getState().setValue("loneliness", 60);
    session.rewrite();
    await vi.advanceTimersByTimeAsync(600);
    expect(session.notice).toMatchObject({ code: "quota" });
    session.rewrite(); // e.g. after the listener adds a key
    await vi.advanceTimersByTimeAsync(600);
    expect(calls).toHaveLength(3);
  });

  it("swaps rewritten bars in once the stream is done", async () => {
    replies.push([program(['Note("piano", "C6", 5, 1, 1)', 'Note("piano", "D6", 6, 1, 1)'])]);
    useKnobStore.getState().setValue("loneliness", 60);
    session.rewrite();
    await vi.advanceTimersByTimeAsync(600);
    const bar5 = timeline.window(16, 20).filter((e) => e.instrument === "piano").map((e) => e.midi);
    expect(bar5).toEqual([84]);
    expect(timeline.window(16, 20).some((e) => e.instrument === "guitar")).toBe(true); // chords untouched
  });

  it("aborts an in-flight rewrite on a new release and keeps unswapped bars", async () => {
    let release!: () => void;
    gate = new Promise((r) => (release = r));
    replies.push([program(['Note("piano", "C6", 5, 1, 1)']).slice(0, -3), "\n])\n"]);
    useKnobStore.getState().setValue("loneliness", 60);
    session.rewrite();
    await vi.advanceTimersByTimeAsync(600);
    expect(calls).toHaveLength(2);
    const before = timeline.window(16, 20).filter((e) => e.instrument === "piano").map((e) => e.midi);

    replies.push([program(['Note("piano", "E6", 7, 1, 1)'])]);
    gate = Promise.resolve();
    useKnobStore.getState().setValue("loneliness", 70);
    session.rewrite();
    await vi.advanceTimersByTimeAsync(600);
    expect(calls[1].signal.aborted).toBe(true);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(timeline.window(16, 20).filter((e) => e.instrument === "piano").map((e) => e.midi)).toEqual(before);
    expect(calls[2].req.context).toContain("Empty Rooms");
  });

  it("ignores rewrite events before fromBar", async () => {
    replies.push([program(['Note("piano", "C7", 1, 1, 1)', 'Note("piano", "C6", 5, 1, 1)'])]);
    useKnobStore.getState().setValue("loneliness", 60);
    session.rewrite();
    await vi.advanceTimersByTimeAsync(600);
    expect(timeline.all().some((e) => e.midi === 96)).toBe(false);
    expect(timeline.all().some((e) => e.midi === 84)).toBe(true);
  });

  it("holds the song open while the next bars are on their way", async () => {
    let release!: () => void;
    gate = new Promise((r) => (release = r));
    replies.push([program(['Chord("Am", 9, 1, 4)'])]);
    session.continue();
    expect(timeline.completeThroughBar).toBe(8);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(timeline.completeThroughBar).toBe(Infinity);
  });

  it("resumes playback a bar early when the song ended before the new bars arrived", async () => {
    let release!: () => void;
    gate = new Promise((r) => (release = r));
    replies.push([program(['Chord("Am", 9, 1, 4)', 'Chord("F", 10, 1, 4)'])]);
    engine.isPlaying.mockReturnValue(true);
    session.continue();
    engine.isPlaying.mockReturnValue(false); // the last bar ran out while we waited
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(engine.play).toHaveBeenCalledTimes(2);
    expect(engine.play).toHaveBeenLastCalledWith(timeline, session.header, 28);
  });

  it("keeps going for 8 more bars", async () => {
    replies.push([program(['Chord("Am", 9, 1, 4)', 'Note("piano", "A4", 10, 1, 2)', 'Note("bass", "A2", 16, 1, 4)'])]);
    session.continue();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls[1].req).toMatchObject({ mode: "continue", fromBar: 9, toBar: 16 });
    expect(timeline.window(32, 64).length).toBeGreaterThan(0);
    expect(session.header?.bars).toBe(16);
    expect(timeline.completeThroughBar).toBe(Infinity);
  });
});
