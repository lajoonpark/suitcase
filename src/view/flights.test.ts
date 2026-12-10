import { describe, expect, it } from "vitest";
import { ev } from "@/test/helpers";
import { FLIGHT_MS, Flights } from "./flights";

const VISIBLE = 8; // beats of glass
const SPB = 0.5; // 120 BPM

describe("Flights", () => {
  it("keeps a note off the glass until it is thrown, then flies it in", () => {
    const f = new Flights();
    const note = [ev("piano", 64, 10)];
    f.update(note, 0, VISIBLE, SPB, 1000);
    expect(f.progress("piano:64:10", 1000)).toBe(0); // 10 beats off: still in the piano
    f.update(note, 4, VISIBLE, SPB, 3000);
    expect(f.progress("piano:64:10", 3000 + FLIGHT_MS / 2)).toBeCloseTo(0.5);
    expect(f.progress("piano:64:10", 3000 + FLIGHT_MS)).toBe(1);
  });

  it("throws a note when the AI writes it, even if its place on the glass is already in view", () => {
    const f = new Flights();
    f.update([], 0, VISIBLE, SPB, 1000);
    f.update([ev("piano", 64, 4)], 0, VISIBLE, SPB, 5000);
    expect(f.progress("piano:64:4", 5000)).toBe(0);
    expect(f.progress("piano:64:4", 5000 + FLIGHT_MS)).toBe(1);
  });

  it("throws a burst from one instrument one after another, not as a block", () => {
    const f = new Flights();
    const burst = [0, 1, 2, 3].map((b) => ev("piano", 60 + b, b + 2));
    f.update(burst, 0, VISIBLE, SPB, 1000);
    const at = burst.map((e) => f.progress(e.id, 1000 + FLIGHT_MS / 2));
    expect(at[0]).toBeGreaterThan(at[1]);
    expect(at[1]).toBeGreaterThan(at[2]);
  });

  it("always lands a note before it sounds", () => {
    const f = new Flights();
    const burst = Array.from({ length: 30 }, (_, i) => ev("drums", 42, i * 0.25 + 0.5));
    const sounding = burst.map((e) => {
      const wall = 1000 + e.startBeat * SPB * 1000;
      for (let t = wall - 125; t <= wall; t += 16) f.update(burst, (t - 1000) / 1000 / SPB, VISIBLE, SPB, t);
      return f.progress(e.id, wall);
    });
    expect(sounding.every((p) => p === 1)).toBe(true);
  });

  it("puts a note that is already due straight on the glass", () => {
    const f = new Flights();
    f.update([ev("piano", 70, 1)], 1.2, VISIBLE, SPB, 1600); // arrived late
    expect(f.progress("piano:70:1", 1600)).toBe(1);
  });

  it("throws everything again when the song starts over", () => {
    const f = new Flights();
    const note = [ev("piano", 64, 0)];
    f.update(note, -4, VISIBLE, SPB, 1000);
    f.update(note, -1, VISIBLE, SPB, 4000);
    expect(f.progress("piano:64:0", 4000)).toBe(1);
    f.update(note, -4, VISIBLE, SPB, 9000);
    expect(f.progress("piano:64:0", 9000)).toBe(0);
  });

  it("doesn't throw filler: the band is only holding on", () => {
    const f = new Flights();
    f.update([{ ...ev("guitar", 55, 4), filler: true }], 0, VISIBLE, SPB, 1000);
    expect(f.progress("guitar:55:4", 1000)).toBe(1);
  });
});
