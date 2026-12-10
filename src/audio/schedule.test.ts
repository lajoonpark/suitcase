import { describe, expect, it } from "vitest";
import { ev } from "@/test/helpers";
import { selectDue } from "./schedule";

describe("selectDue", () => {
  it("returns events starting in [from, to) that are not yet scheduled", () => {
    const a = ev("piano", 60, 0);
    const b = ev("piano", 62, 0.5);
    const c = ev("piano", 64, 1);
    expect(selectDue([a, b, c], 0, 1, new Set([a.id]))).toEqual([b]);
  });
});
