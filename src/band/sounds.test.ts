import { describe, expect, it } from "vitest";
import { INSTRUMENTS } from "@/music/types";
import { castFrom, chairOf, DEFAULT_CAST, gmProgram, SOUND_NAMES, soundsFor } from "./sounds";

describe("the band's sounds", () => {
  it("gives every chair three sounds, its default first", () => {
    expect(INSTRUMENTS.map((c) => soundsFor(c).length)).toEqual([3, 3, 3, 3]);
    for (const c of INSTRUMENTS) expect(soundsFor(c)[0]).toBe(DEFAULT_CAST[c]);
  });

  it("seats every sound in one chair", () => {
    expect(INSTRUMENTS.flatMap(soundsFor).sort()).toEqual([...SOUND_NAMES].sort());
    expect(chairOf("violin")).toBe("piano");
    expect(chairOf("brushes")).toBe("drums");
  });

  it("casts the last sound named for a chair and leaves the others at their default", () => {
    expect(castFrom(["violin", "harp", "music box"])).toEqual({ ...DEFAULT_CAST, piano: "music box", guitar: "harp" });
    expect(castFrom([])).toEqual(DEFAULT_CAST);
  });

  it("knows each sound's General MIDI number", () => {
    expect(SOUND_NAMES.map(gmProgram)).toEqual([0, 10, 40, 25, 27, 46, 33, 32, 38, 0, 40, 25]);
  });
});
