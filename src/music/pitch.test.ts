import { describe, expect, it } from "vitest";
import { barOf, midiToPitch, pitchToMidi, toStartBeat } from "./pitch";

describe("pitchToMidi", () => {
  it("parses naturals, sharps, flats and negative octaves", () => {
    expect(pitchToMidi("A4")).toBe(69);
    expect(pitchToMidi("C4")).toBe(60);
    expect(pitchToMidi("C#4")).toBe(61);
    expect(pitchToMidi("Db4")).toBe(61);
    expect(pitchToMidi("B-1")).toBe(11);
  });

  it("returns null for invalid names", () => {
    expect(pitchToMidi("H4")).toBeNull();
    expect(pitchToMidi("A")).toBeNull();
  });
});

describe("midiToPitch", () => {
  it("names pitches with sharps", () => {
    expect(midiToPitch(61)).toBe("C#4");
  });
});

describe("bar/beat conversion", () => {
  it("converts 1-based bar and beat to a 0-based start beat", () => {
    expect(toStartBeat(1, 1)).toBe(0);
    expect(toStartBeat(3, 2.5)).toBe(9.5);
  });

  it("finds the 1-based bar of a start beat", () => {
    expect(barOf(0)).toBe(1);
    expect(barOf(7.99)).toBe(2);
    expect(barOf(8)).toBe(3);
  });
});
