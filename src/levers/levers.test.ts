import { describe, expect, it } from "vitest";
import { ev, k } from "@/test/helpers";
import { LEVERS, type KnobSpec } from "@/music/types";
import {
  applyLevers,
  faderPosition,
  formatLevers,
  keepAtDensity,
  leverSums,
  NEUTRAL_MIX,
  NO_TRIMS,
  parkedFaders,
  parseLevers,
  brightnessOf,
  performed,
  textureLevels,
  trimFor,
} from "./levers";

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
    expect(neutral.filterHz).toBeGreaterThan(10000); // recordings sound like themselves, not muffled
    expect(brightnessOf(neutral.filterHz)).toBeCloseTo(0);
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

describe("a control that rests where it started", () => {
  const energy = (value: number): KnobSpec => ({ ...k("energy", value, "tempo:+,loudness:+"), tempoRest: 70 });

  it("leaves the tempo alone there, and only the tempo", () => {
    expect(applyLevers([energy(70)]).tempoScale).toBe(1);
    expect(applyLevers([energy(70)]).gainDb).toBeCloseTo(2.4);
  });

  it("speeds up and slows down from there, within the usual limits", () => {
    expect(applyLevers([energy(100)]).tempoScale).toBeCloseTo(2 ** 0.3);
    expect(applyLevers([energy(45)]).tempoScale).toBeCloseTo(2 ** -0.25);
    expect(applyLevers([energy(0)]).tempoScale).toBeCloseTo(Math.SQRT1_2);
  });

  it("holds for a switch that starts on", () => {
    const rush = (value: number): KnobSpec => ({ kind: "toggle", label: "rush", value, levers: parseLevers("tempo:+"), tempoRest: 1 });
    expect(applyLevers([rush(1)]).tempoScale).toBe(1);
    expect(applyLevers([rush(0)]).tempoScale).toBeCloseTo(Math.SQRT1_2);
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
  it("drops the notes of a player who sits out, and only theirs", () => {
    const mix = { ...NEUTRAL_MIX, out: ["bass"] as const };
    expect(performed(ev("bass", 40, 0), mix)).toBeNull();
    expect(performed(ev("piano", 69, 0), mix)).not.toBeNull();
  });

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

describe("faders", () => {
  it("rest where each setting does nothing: swing at the bottom, density at the top, the rest in the middle", () => {
    const rest = Object.fromEntries(LEVERS.map((l) => [l, faderPosition(l, [], NO_TRIMS)]));
    expect(rest).toEqual({ tempo: 0.5, loudness: 0.5, brightness: 0.5, space: 0.5, swing: 0, density: 1 });
  });

  it("stay where they are put, even when knobs already pull that setting past its limit", () => {
    for (const lever of LEVERS) {
      for (const dir of ["+", "-"]) {
        const knobs = [k("a", 100, `${lever}:${dir}`), k("b", 100, `${lever}:${dir}`)];
        for (const p of [0, 0.3, 1]) {
          const trims = { ...NO_TRIMS, [lever]: trimFor(lever, p, knobs) };
          expect(faderPosition(lever, knobs, trims), `${lever}${dir} at ${p}`).toBeCloseTo(p);
        }
      }
    }
  });

  it("add to what the knobs do", () => {
    const trims = { ...NO_TRIMS, tempo: 0.5, swing: 1, density: -1 };
    expect(applyLevers([], trims)).toMatchObject({ tempoScale: 2 ** 0.25, swing: 0.5, density: 0.5 });
    expect(applyLevers([k("sad", 0, "tempo:+")], trims).tempoScale).toBeCloseTo(2 ** -0.25);
    expect(applyLevers([k("fast", 100, "tempo:+")], trims).tempoScale).toBeCloseTo(Math.SQRT2); // never past the end
  });
});

describe("parkedFaders", () => {
  const steady = [ev("drums", 42, 0), ev("drums", 42, 1), ev("piano", 60, 2)];

  it("parks density without quick off-beat hats, and swing without off-beat notes", () => {
    expect(Object.keys(parkedFaders(steady)).sort()).toEqual(["density", "swing"]);
  });

  it("parks neither when there is something for them to change", () => {
    expect(parkedFaders([...steady, ev("drums", 42, 0.25)])).toEqual({});
    expect(Object.keys(parkedFaders([...steady, ev("piano", 60, 1.5)]))).toEqual(["density"]);
  });

  it("parks nothing before there is a song", () => {
    expect(parkedFaders([])).toEqual({});
  });
});

describe("a fader with a one-way range", () => {
  const knob = (lever: string, value: number): KnobSpec => ({ kind: "knob", label: "k", levers: parseLevers(`${lever}:+`), value });

  it("stays where it was put while a knob moves through the part it can't use", () => {
    const swing = { ...NO_TRIMS, swing: trimFor("swing", 0, [knob("swing", 0)]) };
    expect(faderPosition("swing", [knob("swing", 50)], swing)).toBe(0);
    expect(applyLevers([knob("swing", 50)], swing).swing).toBe(0);
    const density = { ...NO_TRIMS, density: trimFor("density", 1, [knob("density", 100)]) };
    expect(faderPosition("density", [knob("density", 50)], density)).toBe(1);
  });
});

describe("textures", () => {
  it("turns a rain control straight into rain, from nothing to full", () => {
    const at = (value: number) => applyLevers([k("rain", value, "rain:+")]).rain;
    expect([at(0), at(50), at(100)]).toEqual([0, 0.5, 1]);
    expect(applyLevers([k("dry", 100, "rain:-")]).rain).toBe(0);
    expect(applyLevers([k("storm", 80, "rain:+"), k("rain", 60, "rain:+")]).rain).toBe(1);
    expect(applyLevers([{ kind: "toggle", label: "vinyl", value: 1, levers: parseLevers("crackle:+") }]).crackle).toBe(1);
    expect(applyLevers([{ kind: "toggle", label: "vinyl", value: 0, levers: parseLevers("crackle:+") }]).crackle).toBe(0);
  });

  it("keeps textures away from the six faders, starts silent, and round-trips", () => {
    expect(Object.keys(leverSums([k("rain", 100, "rain:+,space:+")]))).toEqual([...LEVERS]);
    expect(textureLevels([k("rain", 40, "rain:+"), k("vinyl", 70, "crackle:+")])).toEqual({ rain: 0.4, crackle: 0.7 });
    expect(NEUTRAL_MIX).toMatchObject({ rain: 0, crackle: 0 });
    expect(formatLevers(parseLevers("rain:+,brightness:-"))).toBe("rain:+,brightness:-");
  });
});
