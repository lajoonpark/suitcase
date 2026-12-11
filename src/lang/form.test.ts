import { describe, expect, it } from "vitest";
import { modelFor, partAt, PHRASE_BARS, planFor } from "./form";

describe("partAt", () => {
  it("goes verse, chorus, verse, chorus, bridge, chorus, and round again", () => {
    const parts = Array.from({ length: 8 }, (_, i) => partAt(i * PHRASE_BARS + 1));
    expect(parts).toEqual(["verse", "chorus", "verse", "chorus", "bridge", "chorus", "verse", "chorus"]);
    expect(partAt(8)).toBe("verse");
  });
});

describe("modelFor", () => {
  it("has the hook back after four bars", () => {
    expect([1, 2, 3, 4].map(modelFor)).toEqual([null, null, null, null]);
    expect([5, 6, 7, 8].map(modelFor)).toEqual([1, 2, 3, 4]);
  });

  it("goes by the first time a part was played, however often it has been back", () => {
    expect([17, 49, 97].map(modelFor)).toEqual([1, 1, 1]);
    expect([25, 41, 57].map(modelFor)).toEqual([9, 9, 9]);
  });

  it("always points back, to the same part", () => {
    for (let bar = 1; bar <= 200; bar++) {
      const model = modelFor(bar);
      if (model === null) continue;
      expect(model).toBeLessThanOrEqual(bar - 4);
      expect(partAt(model)).toBe(partAt(bar));
    }
  });
});

describe("planFor", () => {
  it("gives every two bars their own instruction, so a long section can't play through a change", () => {
    const plan = planFor(7, 10);
    expect(plan).toHaveLength(2);
    expect(plan[0]).toMatch(/^Bars 7\.\.8: .*like bars 3\.\.4.*fill/);
    expect(plan[1]).toMatch(/^Bars 9\.\.10: .*chorus begins/i);
  });

  it("tells the first half of a part from the second when the bars don't fall in pairs", () => {
    expect(planFor(6, 7).map((line) => line.split(":")[0])).toEqual(["Bar 6", "Bar 7"]);
    expect(planFor(6, 6)[0]).toMatch(/like bar 2/);
  });

  it("has a part come back with something small changed only once it has been back before", () => {
    expect(planFor(17, 18)[0]).not.toMatch(/small thing/);
    expect(planFor(41, 42)[0]).toMatch(/small thing/);
  });

  it("closes a phrase only in its last bar", () => {
    expect(planFor(5, 6).join()).not.toMatch(/fill/);
    expect(planFor(8, 8)[0]).toMatch(/^Bar 8: .*fill/);
  });
});
