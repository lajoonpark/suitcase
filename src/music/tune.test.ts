import { describe, expect, it } from "vitest";
import { parseProgram } from "@/lang/parse";
import { tuner } from "./tune";

const note = (pitch: string, beat = 1, length = 1, bar = 1) => ({ instrument: "piano" as const, pitch, bar, beat, length });
const chord = (symbol: string, length = 4) => ({ symbol, bar: 1, beat: 1, length });

describe("tuner", () => {
  const over = (symbol: string | null, n: ReturnType<typeof note>, key = "A", scale = "minor") => {
    const t = tuner(key, scale);
    if (symbol) t.chord(chord(symbol));
    return t.note(n).pitch;
  };

  it("leaves what is right alone", () => {
    expect(over("Am", note("B4"))).toBe("B4");
    expect(over(null, note("Bb4"), "F", "major")).toBe("Bb4");
  });

  it("moves a wrong note into the key, to a note of the chord if there is one next to it", () => {
    expect(over("Am", note("D#5"))).toBe("E5");
    expect(over("Dm", note("C#5"))).toBe("D5");
    expect(over("G", note("C#5"))).toBe("D5");
  });

  it("keeps notes outside the key that belong to the chord", () => {
    expect(over("E", note("G#4"))).toBe("G#4");
    expect(over("Am", note("G#4"))).toBe("A4");
  });

  it("keeps short notes between the beats: they are passing by", () => {
    expect(over("Am", note("D#5", 2.5, 0.5))).toBe("D#5");
    expect(over("Am", note("D#5", 2, 0.5))).toBe("E5");
  });

  it("settles a long note that grinds against the chord, but not a short one", () => {
    expect(over("C", note("F4", 1, 4), "C", "major")).toBe("E4");
    expect(over("C", note("F4", 1, 1), "C", "major")).toBe("F4");
    expect(over("Fmaj7", note("F4", 1, 4), "C", "major")).toBe("F4");
  });

  it("goes by the chord that sounds at that moment", () => {
    const t = tuner("A", "minor");
    t.chord(chord("E", 2));
    expect(t.note(note("G#4", 1)).pitch).toBe("G#4");
    expect(t.note(note("G#4", 3)).pitch).not.toBe("G#4");
  });

  it("touches nothing in a scale it doesn't know, or a note it can't read", () => {
    expect(over("Am", note("D#5"), "A", "hirajoshi")).toBe("D#5");
    expect(over("Am", note("H5"))).toBe("H5");
  });
});

describe("parseProgram with wrong notes", () => {
  const source = `root = Song("Test", 90, "A", "minor", 2, [], [
  Chord("Am", 1, 1, 4, true),
  Note("bass", "A2", 1, 1, 4, 0.8),
  Note("piano", "C#5", 1, 1, 1, 0.7),
  Note("piano", "F4", 1, 2, 3, 0.7),
  Chord("E", 2, 1, 4, true),
  Note("piano", "G#4", 2, 1, 1, 0.7),
  Note("piano", "C5", 2, 2, 3, 0.7)
])
`;

  it("never changes a note that has already been given out while the rest streams in", () => {
    let before: string[] = [];
    for (let end = 0; end <= source.length; end++) {
      const notes = parseProgram(source.slice(0, end), false).notes.map((n) => n.pitch);
      expect(notes.slice(0, before.length)).toEqual(before);
      before = notes;
    }
    expect(before).toEqual(["A2", "C5", "E4", "G#4", "B4"]);
  });
});
