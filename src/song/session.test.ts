import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sadExample } from "@/lang/fixtures/sad";
import { latestBar, parseProgram } from "@/lang/parse";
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
      if (latestBar(parseProgram(text, false)) >= 2) {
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
      { label: "loneliness", value: 40 },
      { label: "let it resolve hopefully", value: 0 },
    ]);
    expect(req.context).toContain("Empty Rooms");
  });

  it("swaps rewritten bars in once the stream is done", async () => {
    replies.push([program(['Note("piano", "C6", 5, 1, 1)', 'Note("piano", "D6", 6, 1, 1)'])]);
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
    session.rewrite();
    await vi.advanceTimersByTimeAsync(600);
    expect(calls).toHaveLength(2);
    const before = timeline.window(16, 20).filter((e) => e.instrument === "piano").map((e) => e.midi);

    replies.push([program(['Note("piano", "E6", 7, 1, 1)'])]);
    gate = Promise.resolve();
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
    session.rewrite();
    await vi.advanceTimersByTimeAsync(600);
    expect(timeline.all().some((e) => e.midi === 96)).toBe(false);
    expect(timeline.all().some((e) => e.midi === 84)).toBe(true);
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
