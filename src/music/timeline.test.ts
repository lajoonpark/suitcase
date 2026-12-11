import { beforeEach, describe, expect, it } from "vitest";
import { ev } from "@/test/helpers";
import { Timeline } from "./timeline";

describe("Timeline", () => {
  let tl: Timeline;
  beforeEach(() => {
    tl = new Timeline();
  });

  it("adds events idempotently and windows them by start beat", () => {
    tl.add([ev("piano", 60, 0)]);
    tl.add([ev("piano", 60, 0)]);
    expect(tl.all()).toHaveLength(1);
    tl.add([ev("piano", 62, 4)]);
    expect(tl.window(0, 4).map((e) => e.startBeat)).toEqual([0]);
  });

  it("bumps version and notifies subscribers on change only", () => {
    let calls = 0;
    const unsubscribe = tl.subscribe(() => calls++);
    tl.add([ev("piano", 60, 0)]);
    tl.add([ev("piano", 60, 0)]);
    expect(calls).toBe(1);
    expect(tl.version).toBe(1);
    unsubscribe();
    tl.clear();
    expect(calls).toBe(1);
    expect(tl.all()).toHaveLength(0);
  });

  it("tracks how far the stream has moved", () => {
    tl.markStreamPosition(3, false);
    expect(tl.completeThroughBar).toBe(2);
    tl.markStreamPosition(3, true);
    expect(tl.completeThroughBar).toBe(Infinity);
  });

  it("swaps a rewritten bar only once the stream moves past it", () => {
    tl.add([ev("piano", 60, 0)]);
    tl.add([ev("piano", 60, 8), ev("piano", 62, 12)]); // bars 3 and 4
    const s = tl.beginRewrite(3);
    s.add([ev("piano", 64, 8)]); // bar 3, not yet past it
    expect(tl.window(8, 12).map((e) => e.midi)).toEqual([60]);
    s.add([ev("piano", 65, 12)]); // bar 4 arrives => bar 3 swaps
    expect(tl.window(8, 12).map((e) => e.midi)).toEqual([64]);
    expect(tl.fading.map((f) => f.event.midi)).toContain(60);
    s.abort(); // bar 4 untouched
    expect(tl.window(12, 16).map((e) => e.midi)).toEqual([62]);

    const s2 = tl.beginRewrite(4);
    s2.add([ev("piano", 67, 12)]);
    s2.commit();
    expect(tl.window(12, 16).map((e) => e.midi)).toEqual([67]);
  });

  it("swaps per instrument, so a part-ordered stream never empties a bar", () => {
    tl.add([ev("guitar", 57, 8, 4), ev("guitar", 57, 12, 4), ev("piano", 69, 8), ev("piano", 69, 12)]);
    const s = tl.beginRewrite(3);
    s.add([ev("guitar", 53, 8, 4), ev("guitar", 53, 12, 4)]); // new chords for bars 3 and 4
    expect(tl.window(8, 12).map((e) => `${e.instrument}${e.midi}`).sort()).toEqual(["guitar53", "piano69"]);
    s.add([ev("piano", 72, 8)]); // melody for bar 3 still pending
    expect(tl.window(8, 12).map((e) => `${e.instrument}${e.midi}`).sort()).toEqual(["guitar53", "piano69"]);
    s.commit();
    expect(tl.window(8, 12).map((e) => `${e.instrument}${e.midi}`).sort()).toEqual(["guitar53", "piano72"]);
    expect(tl.window(12, 16).map((e) => `${e.instrument}${e.midi}`).sort()).toEqual(["guitar53", "piano69"]);
  });

  it("clears the instruments the finished bars leave out, and only in those bars", () => {
    tl.add([ev("guitar", 57, 8, 4), ev("piano", 69, 8), ev("guitar", 57, 12, 4), ev("piano", 69, 12), ev("piano", 69, 16)]);
    const s = tl.beginRewrite(3);
    s.add([ev("guitar", 53, 8, 4), ev("guitar", 53, 12, 4)]);
    s.commit(3);
    const heard = (bar: number) => tl.window((bar - 1) * 4, bar * 4).map((e) => `${e.instrument}${e.midi}`).sort();
    expect([3, 4, 5].map(heard)).toEqual([["guitar53"], ["guitar53", "piano69"], ["piano69"]]);
    expect(tl.fading.map((f) => f.event.instrument)).toContain("piano");
  });

  it("ignores rewrite events before fromBar and keeps identical notes without fading them", () => {
    tl.add([ev("piano", 60, 0), ev("piano", 60, 8)]);
    const s = tl.beginRewrite(3);
    s.add([ev("piano", 72, 0), ev("piano", 60, 8)]);
    s.commit();
    expect(tl.window(0, 4).map((e) => e.midi)).toEqual([60]);
    expect(tl.window(8, 12).map((e) => e.midi)).toEqual([60]);
    expect(tl.fading).toHaveLength(0);
  });

  it("prunes fading events after 400 ms", () => {
    let now = 1000;
    const t = new Timeline(() => now);
    t.add([ev("piano", 60, 0)]);
    const s = t.beginRewrite(1);
    s.add([ev("piano", 62, 0)]);
    s.commit();
    expect(t.fading).toHaveLength(1);
    now = 1399;
    t.pruneFading(now);
    expect(t.fading).toHaveLength(1);
    t.pruneFading(1401);
    expect(t.fading).toHaveLength(0);
  });

  it("holds the last chord and loops drums into an empty bar until real notes arrive", () => {
    const h = new Timeline();
    h.add([ev("drums", 36, 0), ev("drums", 42, 2), ev("guitar", 57, 0, 4), ev("guitar", 60, 0, 4)]);
    h.holdBar(2);
    expect(h.window(4, 8).filter((e) => e.filler)).toHaveLength(4);
    h.add([ev("piano", 69, 4)]);
    expect(h.window(4, 8).filter((e) => e.filler)).toHaveLength(0);
  });

  it("holds a strummed chord as a whole", () => {
    const h = new Timeline();
    h.add([ev("guitar", 57, 0, 4), ev("guitar", 60, 0.03, 3.97), ev("guitar", 64, 0.06, 3.94)]);
    h.holdBar(2);
    expect(h.window(4, 8).map((e) => e.midi)).toEqual([57, 60, 64]);
  });

  it("holds the chord even when the bar already has drums", () => {
    const h = new Timeline();
    h.add([ev("drums", 36, 0), ev("drums", 36, 4), ev("guitar", 57, 0, 4)]);
    h.holdBar(2);
    const bar2 = h.window(4, 8);
    expect(bar2.filter((e) => e.filler).map((e) => e.instrument)).toEqual(["guitar"]);
    expect(bar2.filter((e) => e.instrument === "drums")).toHaveLength(1);
  });

  it("lets a real event replace a filler with the same id", () => {
    const h = new Timeline();
    h.add([ev("guitar", 57, 0, 4)]);
    h.holdBar(2);
    h.add([ev("guitar", 57, 4, 4)]);
    const bar2 = h.window(4, 8);
    expect(bar2.map((e) => e.midi)).toEqual([57]);
    expect(bar2[0].filler).toBeFalsy();
  });
});
