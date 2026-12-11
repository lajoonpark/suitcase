import { describe, expect, it } from "vitest";
import { ev } from "@/test/helpers";
import { barToHold, selectDue, selectLate } from "./schedule";

describe("selectDue", () => {
  it("returns events starting in [from, to) that are not yet scheduled", () => {
    const a = ev("piano", 60, 0);
    const b = ev("piano", 62, 0.5);
    const c = ev("piano", 64, 1);
    expect(selectDue([a, b, c], 0, 1, new Set([a.id]))).toEqual([b]);
  });
});

describe("selectLate", () => {
  it("returns unscheduled pitched notes that started already but are still sounding", () => {
    const sounding = ev("piano", 60, 3, 2); // 3..5
    const over = ev("piano", 62, 2, 1); // 2..3
    const drum = ev("drums", 36, 3.5, 0.25);
    const done = ev("guitar", 57, 3, 4);
    expect(selectLate([sounding, over, drum, done], 4, new Set([done.id]))).toEqual([sounding]);
  });

  it("skips notes with almost nothing left", () => {
    expect(selectLate([ev("piano", 60, 3, 1.05)], 4, new Set())).toEqual([]);
  });
});

describe("barToHold", () => {
  it("leaves the next bar alone while there is still time for it to be written", () => {
    expect(barToHold(12, 1, 4)).toBeNull(); // bar 5 is unwritten, but 4 s away
    expect(barToHold(15, 1, 4)).toBeNull(); // 1 s
  });

  it("has the band hold on when the next bar is about to start unwritten", () => {
    expect(barToHold(15.5, 1, 4)).toBe(5);
    expect(barToHold(15.5, 1, 5)).toBeNull(); // it is there
  });

  it("keeps quiet before the song and once everything is written", () => {
    expect(barToHold(-0.2, 0.5, 0)).toBeNull();
    expect(barToHold(19.9, 0.5, Infinity)).toBeNull();
  });
});
