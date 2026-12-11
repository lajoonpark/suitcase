import { describe, expect, it } from "vitest";
import { ev } from "@/test/helpers";
import { DRUM_MIDI } from "./expand";
import { touch } from "./feel";

describe("touch", () => {
  it("is never quite on the grid or twice as loud, yet always the same for the same note", () => {
    const notes = Array.from({ length: 40 }, (_, i) => touch(ev("piano", 60, i)));
    expect(new Set(notes.map((n) => n.velocity)).size).toBeGreaterThan(30);
    expect(new Set(notes.map((n) => n.lateSec)).size).toBeGreaterThan(30);
    expect(notes).toEqual(Array.from({ length: 40 }, (_, i) => touch(ev("piano", 60, i))));
  });

  it("is never early, and never late enough to notice", () => {
    for (const chair of ["piano", "guitar", "bass"] as const) {
      for (let beat = 0; beat < 50; beat += 0.25) {
        const { velocity, lateSec } = touch(ev(chair, 60, beat));
        expect(lateSec).toBeGreaterThanOrEqual(0);
        expect(lateSec).toBeLessThan(0.02);
        expect(velocity).toBeGreaterThan(0);
        expect(velocity).toBeLessThanOrEqual(1);
      }
    }
  });

  it("keeps the drums on the beat and the hats quieter between beats, with only a few different hits", () => {
    const hats = Array.from({ length: 64 }, (_, i) => touch(ev("drums", DRUM_MIDI.hat, i / 4)));
    expect(hats.every((h) => h.lateSec === 0)).toBe(true);
    expect(hats[2].velocity).toBeLessThan(hats[0].velocity);
    expect(hats[1].velocity).toBeLessThan(hats[2].velocity);
    expect(new Set(hats.map((h) => h.velocity)).size).toBe(3);
  });

  it("plays a written accent as one", () => {
    expect(touch({ ...ev("drums", DRUM_MIDI.hat, 0.25), velocity: 1 }).velocity).toBe(1);
  });
});
