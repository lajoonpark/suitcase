import { describe, expect, it } from "vitest";
import { notesOfKey, scaleSteps } from "./scale";

const sorted = (notes: Set<number> | null) => notes && [...notes].sort((a, b) => a - b);

describe("notesOfKey", () => {
  it("knows the modes, in any key and spelling", () => {
    expect(sorted(notesOfKey("A", "minor"))).toEqual([0, 2, 4, 5, 7, 9, 11]);
    expect(notesOfKey("Bb", "Major")).toEqual(notesOfKey("A#", "ionian"));
    expect(sorted(notesOfKey("D", "dorian"))).toEqual([0, 2, 4, 5, 7, 9, 11]);
  });

  it("takes a pentatonic scale for the key it is part of", () => {
    expect(scaleSteps("minor pentatonic")).toEqual(scaleSteps("minor"));
  });

  it("doesn't guess", () => {
    expect(notesOfKey("A", "hirajoshi")).toBeNull();
    expect(notesOfKey("H", "minor")).toBeNull();
  });
});
