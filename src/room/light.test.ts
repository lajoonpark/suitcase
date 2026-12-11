import { describe, expect, it } from "vitest";
import { applyLevers, NEUTRAL_MIX } from "@/levers/levers";
import { k } from "@/test/helpers";
import { roomLight } from "./light";

const mixFor = (value: number, levers: string) => applyLevers([k("feeling", value, levers)]);

describe("roomLight", () => {
  it("turns the lamps up and down with brightness, never fully off", () => {
    const dim = roomLight(mixFor(0, "brightness:+"), "minor").lamps;
    const rest = roomLight(NEUTRAL_MIX, "minor").lamps;
    const bright = roomLight(mixFor(100, "brightness:+"), "minor").lamps;
    expect(dim).toBeCloseTo(0.25);
    expect(rest).toBeGreaterThan(dim);
    expect(bright).toBeCloseTo(1);
    expect(bright).toBeGreaterThan(rest);
  });

  it("fills the back of the room with haze as space grows", () => {
    expect(roomLight(mixFor(0, "space:+"), "minor").haze).toBeCloseTo(0);
    expect(roomLight(mixFor(100, "space:+"), "minor").haze).toBeCloseTo(1);
  });

  it("makes the band move more when it plays louder, within limits", () => {
    const quiet = roomLight(mixFor(0, "loudness:+"), "minor").motion;
    const loud = roomLight(mixFor(100, "loudness:+"), "minor").motion;
    expect(quiet).toBeGreaterThanOrEqual(0.6);
    expect(loud).toBeLessThanOrEqual(1.3);
    expect(roomLight(NEUTRAL_MIX, "minor").motion).toBeCloseTo(1);
    expect(loud).toBeGreaterThan(quiet);
  });

  it.each([
    ["minor", true],
    ["Minor", true],
    ["harmonic minor", true],
    ["dorian", true],
    ["phrygian", true],
    ["major", false],
    ["lydian", false],
    ["", false],
  ])("scale %j is dusk: %s", (scale, dusk) => {
    expect(roomLight(NEUTRAL_MIX, scale).dusk).toBe(dusk);
  });

  it("lets the moon into a dark sad room and the sun into a bright happy one", () => {
    const beam = (brightness: string, scale: string) => roomLight(applyLevers([k("x", 100, `brightness:${brightness}`)]), scale).beam;
    expect(beam("-", "minor")).toBeGreaterThan(beam("+", "minor"));
    expect(beam("+", "major")).toBeGreaterThan(beam("-", "major"));
    for (const b of [beam("-", "minor"), beam("+", "minor"), beam("-", "major"), beam("+", "major")]) {
      expect(b).toBeGreaterThan(0);
      expect(b).toBeLessThanOrEqual(1);
    }
  });
});
