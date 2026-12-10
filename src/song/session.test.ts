import { beforeEach, describe, expect, it, vi } from "vitest";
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
  return { play: vi.fn(), stop: vi.fn(), nowBeat: vi.fn(() => 0), bpm: vi.fn(() => 70) } satisfies PlaybackEngine;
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
