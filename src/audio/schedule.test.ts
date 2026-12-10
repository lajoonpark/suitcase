import { describe, expect, it } from "vitest";
import { ev } from "@/test/helpers";
import { selectDue, selectLate } from "./schedule";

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
