import { describe, expect, it } from "vitest";
import { ev, k } from "@/test/helpers";
import { applyLevers, keepAtDensity, leverSums, NEUTRAL_MIX, parseLevers, performed } from "./levers";

describe("parseLevers", () => {
  it("parses lever:direction pairs and skips unknown levers and bad tokens", () => {
    expect(parseLevers("tempo:-,space:+,bogus:+,loudness")).toEqual([
      { lever: "tempo", dir: -1 },
      { lever: "space", dir: 1 },
    ]);
  });
});

describe("applyLevers", () => {
  it("is neutral with every knob centred", () => {
    const neutral = applyLevers([{ kind: "knob", label: "x", value: 50, levers: parseLevers("tempo:-") }]);
    expect(neutral).toMatchObject({ tempoScale: 1, gainDb: 0, reverbWet: 0.3, swing: 0, density: 1 });
    expect(neutral.filterHz).toBeCloseTo(600 * Math.sqrt(20000 / 600));
  });

  it("maps a maxed knob onto its levers", () => {
    const lonely = applyLevers([
      { kind: "knob", label: "loneliness", value: 100, levers: parseLevers("tempo:-,density:-") },
    ]);
    expect(lonely.tempoScale).toBeCloseTo(Math.SQRT1_2);
    expect(lonely.density).toBe(0.5);
  });

  it("clamps two knobs pushing the same lever", () => {
    expect(applyLevers([k("a", 100, "space:+"), k("b", 100, "space:+")]).reverbWet).toBeCloseTo(0.5);
  });

  it("applies a toggle fully when on and not at all when off", () => {
    const on = applyLevers([{ kind: "toggle", label: "t", value: 1, levers: parseLevers("loudness:+,swing:+") }]);
    expect(on).toMatchObject({ gainDb: 6, swing: 0.5 });
    const off = applyLevers([{ kind: "toggle", label: "t", value: 0, levers: parseLevers("loudness:+") }]);
    expect(off.gainDb).toBe(0);
  });

  it("darkens the filter as brightness goes down", () => {
    expect(applyLevers([k("dark", 0, "brightness:+")]).filterHz).toBeCloseTo(600);
    expect(applyLevers([k("bright", 100, "brightness:+")]).filterHz).toBeCloseTo(20000);
  });
});

describe("keepAtDensity", () => {
  it("thins only off-beat hats", () => {
    expect(keepAtDensity(ev("drums", 42, 0.25), 0)).toBe(false); // odd step at density 0
    expect(keepAtDensity(ev("drums", 42, 0.5), 0)).toBe(true); // even step
    expect(keepAtDensity(ev("piano", 60, 0.25), 0)).toBe(true);
    expect(keepAtDensity(ev("drums", 38, 0.25), 0)).toBe(true);
    expect(keepAtDensity(ev("drums", 42, 0.25), 1)).toBe(true);
  });

  it("is deterministic", () => {
    const hats = Array.from({ length: 64 }, (_, i) => ev("drums", 42, i * 0.5 + 0.25));
    const kept = hats.filter((e) => keepAtDensity(e, 0.5)).length;
    expect(hats.filter((e) => keepAtDensity(e, 0.5)).length).toBe(kept);
    expect(kept).toBeGreaterThan(10);
    expect(kept).toBeLessThan(54);
  });
});

describe("performed", () => {
  it("is what the band actually plays: density drops hats, swing delays offbeats", () => {
    const mix = { ...NEUTRAL_MIX, density: 0, swing: 0.3 };
    expect(performed(ev("drums", 42, 0.25), mix)).toBeNull();
    expect(performed(ev("piano", 60, 0.5), mix)!.startBeat).toBeCloseTo(0.6);
    expect(performed(ev("piano", 60, 0.25), mix)!.startBeat).toBeCloseTo(0.3);
    expect(performed(ev("piano", 60, 1), mix)!.startBeat).toBe(1);
    const e = ev("bass", 40, 2.5);
    expect(performed(e, NEUTRAL_MIX)).toBe(e);
  });
});

describe("leverSums", () => {
  it("adds up what every control pulls, clamped to the lever's travel", () => {
    const sums = leverSums([k("loneliness", 100, "tempo:-,space:+"), k("ache", 75, "space:+,brightness:-")]);
    expect(sums).toEqual({ tempo: -1, loudness: 0, brightness: -0.5, space: 1, swing: 0, density: 0 });
  });
});
