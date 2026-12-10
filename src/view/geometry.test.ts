import { describe, expect, it } from "vitest";
import { DRUM_MIDI } from "@/music/expand";
import { ev } from "@/test/helpers";
import { arcPoint, drumRect, foldIntoRange, layoutKeyboard, layoutPads, noteRect, throwPoint } from "./geometry";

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

describe("throwPoint", () => {
  it("stands inside the room, in front of the instrument that plays the note", () => {
    const x = (i: Parameters<typeof throwPoint>[0], midi = 60) => throwPoint(i, midi, 1280, 352).x / 1280;
    expect(x("bass")).toBeLessThan(x("guitar"));
    expect(x("guitar")).toBeLessThan(x("piano"));
    expect(x("piano")).toBeLessThan(x("drums", DRUM_MIDI.hat));
    expect(x("drums", DRUM_MIDI.hat)).toBeLessThan(x("drums", DRUM_MIDI.kick));
    for (const i of ["bass", "guitar", "piano", "drums"] as const) {
      const { y } = throwPoint(i, DRUM_MIDI.kick, 1280, 352);
      expect(y).toBeGreaterThan(352 * 0.4);
      expect(y).toBeLessThan(352);
    }
  });

  it("follows the instruments down when a narrow room makes them smaller", () => {
    expect(throwPoint("piano", 60, 390, 500).y).toBeGreaterThan(throwPoint("piano", 60, 1280, 500).y);
  });
});

describe("arcPoint", () => {
  const from = { x: 100, y: 300 };
  const to = { x: 500, y: 100 };
  it("leaves the instrument, arrives at the place on the glass and rises above both on the way", () => {
    expect(arcPoint(from, to, 0)).toEqual(from);
    expect(arcPoint(from, to, 1)).toEqual(to);
    const heights = Array.from({ length: 20 }, (_, i) => arcPoint(from, to, i / 19).y);
    expect(Math.min(...heights)).toBeLessThan(100);
  });

  it("stays on the glass even when thrown right to the top", () => {
    const high = Array.from({ length: 50 }, (_, i) => arcPoint(from, { x: 500, y: 24 }, i / 49).y);
    expect(Math.min(...high)).toBeGreaterThan(10);
  });
});
