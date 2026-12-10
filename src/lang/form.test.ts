import { describe, expect, it } from "vitest";
import { partAt, planFor } from "./form";

describe("partAt", () => {
  it("leaves the opening idea every other phrase, for two different places", () => {
    const parts = [1, 9, 17, 25, 33, 41, 49, 57].map(partAt);
    expect(parts).toEqual(["idea", "contrast", "return", "new", "return", "contrast", "return", "new"]);
    expect(partAt(8)).toBe("idea");
  });
});

describe("planFor", () => {
  it("gives every four bars their own instruction, so a long section can't play through a change", () => {
    const plan = planFor(7, 10);
    expect(plan).toHaveLength(2);
    expect(plan[0]).toMatch(/^Bars 7\.\.8: .*fill/);
    expect(plan[1]).toMatch(/^Bars 9\.\.10: .*contrast/i);
  });

  it("asks the second half of a phrase to answer the first, not to repeat it", () => {
    expect(planFor(3, 4)[0]).not.toBe(planFor(5, 6)[0].replace("5..6", "3..4"));
    expect(planFor(5, 6)[0]).toMatch(/answer/i);
  });

  it("closes a phrase only in its last bar", () => {
    expect(planFor(5, 6).join()).not.toMatch(/fill/);
    expect(planFor(8, 8)[0]).toMatch(/^Bar 8: .*fill/);
  });
});
