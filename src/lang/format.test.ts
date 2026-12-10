import { describe, expect, it } from "vitest";
import { sadExample } from "./fixtures/sad";
import { formatBars } from "./format";
import { parseProgram } from "./parse";

describe("formatBars", () => {
  const bars = formatBars(parseProgram(sadExample, true), 1, 8);

  it("writes each bar's parts back as OpenUI Lang lines", () => {
    expect(bars.get(2)!.slice(0, 3)).toEqual([
      'Chord("F", 2, 1, 4, true)',
      'Note("bass", "F2", 2, 1, 4, 0.8)',
      'Note("piano", "A4", 2, 1, 1.5, 0.7)',
    ]);
  });

  it("gives back the same music when read again", () => {
    const lines = [...bars.values()].flat();
    const again = parseProgram(`root = Song("x", 70, "A", "minor", 8, [], [\n${lines.join(",\n")}\n])\n`, true);
    const first = parseProgram(sadExample, true);
    expect(again.errors).toEqual([]);
    expect(again.chords).toEqual(first.chords);
    expect(again.notes).toEqual(first.notes.filter((n) => n.pitch !== "H4")); // can't be played, so not shown back
  });

  it("keeps to the bars asked for and stops drum patterns at the last one", () => {
    const part = formatBars(parseProgram(sadExample, true), 1, 2);
    expect([...part.keys()]).toEqual([1, 2]);
    expect(part.get(1)![0]).toMatch(/^DrumPattern\(1, 2, /);
  });
});
