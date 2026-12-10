import { describe, expect, it } from "vitest";
import { ev } from "@/test/helpers";
import { drumRect, foldIntoRange, layoutKeyboard, layoutPads, noteRect } from "./geometry";

const e = ev("piano", 60, 0);

describe("layoutKeyboard", () => {
  const keys = layoutKeyboard(720);

  it("lays 61 keys (36 white) across the width", () => {
    expect(keys.size).toBe(61);
    expect(keys.get(36)).toMatchObject({ x: 0, w: 20, black: false });
    expect(keys.get(96)).toMatchObject({ x: 700, w: 20, black: false });
  });

  it("centres narrower black keys on white-key boundaries", () => {
    expect(keys.get(37)!.black).toBe(true);
    expect(keys.get(37)).toMatchObject({ x: 20 - 6, w: 12 });
  });
});

describe("foldIntoRange", () => {
  it("shifts pitches by octaves into C2-C7", () => {
    expect(foldIntoRange(24)).toBe(36);
    expect(foldIntoRange(101)).toBe(89);
    expect(foldIntoRange(60)).toBe(60);
  });
});

describe("noteRect", () => {
  const keys = layoutKeyboard(720);

  it("places a note by how far ahead of the playhead it starts", () => {
    const r = noteRect({ ...e, midi: 60, startBeat: 4, lengthBeats: 1 }, 2, 8, 800, keys)!;
    expect(r.y + r.h).toBeCloseTo(600); // 2 beats ahead of 8 visible => 1/4 up from the bottom
    expect(r.h).toBeCloseTo(100);
    expect(r.x).toBe(keys.get(60)!.x);
  });

  it("returns null off-screen and for drums", () => {
    expect(noteRect({ ...e, startBeat: 20 }, 0, 8, 800, keys)).toBeNull();
    expect(noteRect({ ...e, startBeat: 0, lengthBeats: 1 }, 2, 8, 800, keys)).toBeNull();
    expect(noteRect({ ...e, instrument: "drums", midi: 36 }, 0, 8, 800, keys)).toBeNull();
  });

  it("draws out-of-range pitches on the folded key", () => {
    const r = noteRect({ ...e, midi: 24 }, 0, 8, 800, keys)!;
    expect(r.x).toBe(keys.get(36)!.x);
  });
});

describe("drum pads", () => {
  const pads = layoutPads(600, 120);

  it("splits the pad column into kick, snare and hat lanes", () => {
    expect(pads.get(36)).toMatchObject({ x: 600, w: 40 });
    expect(pads.get(38)).toMatchObject({ x: 640, w: 40 });
    expect(pads.get(42)).toMatchObject({ x: 680, w: 40 });
  });

  it("drops drum hits into their lane", () => {
    const r = drumRect(ev("drums", 38, 4, 0.25), 2, 8, 800, pads)!;
    expect(r.x).toBe(640);
    expect(r.y + r.h).toBeCloseTo(600);
    expect(drumRect(e, 0, 8, 800, pads)).toBeNull();
  });
});
