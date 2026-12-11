import { describe, expect, it } from "vitest";
import { sadExample } from "./fixtures/sad";
import { parseProgram, streamBar } from "./parse";

const text = sadExample;

describe("parseProgram", () => {
  it("parses a complete program into header, knobs and parts", () => {
    const full = parseProgram(text, true);
    expect(full.header).toMatchObject({ bars: 8 });
    expect(full.knobs).toHaveLength(2);
    expect(full.knobs[0].levers.length).toBeGreaterThan(0);
    expect(full.drums).toHaveLength(1);
    expect(full.chords).toHaveLength(8);
    expect(full.notes.filter((n) => n.instrument === "piano").length).toBeGreaterThan(20);
  });

  it("ignores a half-written last line while streaming", () => {
    const lines = text.split("\n");
    const partialText = lines.slice(0, 4).join("\n") + "\n" + lines[4].slice(0, 10);
    const partial = parseProgram(partialText, false);
    expect(partial.header).not.toBeNull();
    expect(partial.drums).toHaveLength(0);
  });

  it("never throws on truncated or garbage input", () => {
    expect(() => parseProgram('root = Song("x", 70', false)).not.toThrow();
    expect(parseProgram("garbage ((( \n", true).header).toBeNull();
  });

  it("reports invalid elements as errors and keeps the rest", () => {
    const bad = parseProgram(
      'root = Song("x", 90, "C", "major", 8, [], [\n  Chord("C", "one", 1, 4),\n  Chord("F", 2, 1, 4)\n])\n',
      true,
    );
    expect(bad.chords).toHaveLength(1);
    expect(bad.errors.length).toBeGreaterThan(0);
  });

  it("reads who plays, and skips a player it does not know", () => {
    const source = 'root = Song("t", 90, "C", "major", 2, [Player("violin"), Player("kazoo"), Player("brushes"), Knob("hope", "tempo:+", 50)], [])\n';
    const p = parseProgram(source, true);
    expect(p.players).toEqual(["violin", "brushes"]);
    expect(p.knobs).toHaveLength(1);
  });
});

// The model does not always keep every part in the one array it is asked for.
// Whatever the brackets look like, a well-formed part has to be played.
describe("parseProgram with parts outside the parts array", () => {
  const head = 'root = Song("t", 132, "C", "major", 8, [Knob("happy", "tempo:+", 70)], ';
  const drums = 'DrumPattern(1, 8, "x...x...x...x...", "....x.......x...", "x.x.x.x.x.x.x.x.")';
  const chord = 'Chord("C", 1, 1, 4, true)';
  const bass = 'Note("bass", "C2", 1, 1, 1, 0.8)';
  const piano = 'Note("piano", "E5", 2, 1, 1, 0.8)';
  const shapes: Record<string, string> = {
    "a second array for the music": `${head}[\n  ${drums}\n], [\n  ${chord},\n  ${bass},\n  ${piano}\n])\n`,
    "an array per bar": `${head}[\n  ${drums}\n], [\n  ${chord},\n  ${bass}\n], [\n  ${piano}\n])\n`,
    "nested arrays": `${head}[\n  [${drums}],\n  [${chord}, ${bass}],\n  [${piano}]\n])\n`,
    "loose lines after the song": `${head}[\n  ${drums}\n])\n${chord}\n${bass}\n${piano}\n`,
    "named lines nobody refers to": `${head}[\n  ${drums}\n])\nc1 = ${chord}\nb1 = ${bass}\np1 = ${piano}\n`,
    "named lines the song refers to": `${head}[d1, c1, b1, p1])\nd1 = ${drums}\nc1 = ${chord}\nb1 = ${bass}\np1 = ${piano}\n`,
    "a name given inside the array": `${head}[\n  drums = ${drums},\n  drums,\n  ${chord},\n  ${bass},\n  ${piano}\n])\n`,
    "divider lines": `${head}[\n  ${drums},\n  -- Bar 1 --\n  ${chord},\n  ${bass},\n  -- Bar 2 --\n  ${piano}\n])\n`,
    "a part missing its closing bracket": `${head}[\n  ${drums},\n  Chord("C", 1, 1, 4,\n  ${chord},\n  ${bass},\n  ${piano}\n])\n`,
  };

  for (const [name, source] of Object.entries(shapes)) {
    it.each([false, true])(`keeps every part given ${name} (complete: %s)`, (complete) => {
      const p = parseProgram(source, complete);
      expect(p.header).toMatchObject({ title: "t", bpm: 132 });
      expect(p.knobs).toHaveLength(1);
      expect(p.drums).toHaveLength(1);
      expect(p.chords).toEqual([expect.objectContaining({ symbol: "C", bar: 1, length: 4 })]);
      expect(p.notes.map((n) => n.pitch)).toEqual(["C2", "E5"]);
      expect(streamBar(p)).toBe(2);
    });
  }
});

describe("streamBar", () => {
  it("is not moved on by drum patterns, which are written for many bars ahead", () => {
    const source = `root = Song("t", 90, "C", "major", 8, [], [
  DrumPattern(1, 4, "x...", "....", "x.x."),
  DrumPattern(5, 4, "x...", "....", "x.x."),
`;
    expect(streamBar(parseProgram(source, false))).toBe(1);
    expect(streamBar(parseProgram(`${source}  Chord("C", 1, 1, 4),\n  Chord("F", 2, 1, 4),\n  DrumPattern(8, 1, "x", "x", "x"),\n`, false))).toBe(2);
  });

  it("is the bar of the last part written, so a bar counts as done only once the next one starts", () => {
    const lines = text.split("\n");
    const upTo = (n: number) => parseProgram(lines.slice(0, n).join("\n") + "\n", false);
    expect(streamBar(upTo(5))).toBe(1); // drums only
    const firstBar2 = lines.findIndex((l) => /^\s*Chord\("\w+", 2,/.test(l));
    expect(streamBar(upTo(firstBar2))).toBe(1);
    expect(streamBar(upTo(firstBar2 + 1))).toBe(2);
    expect(streamBar(parseProgram(text, true))).toBe(8);
    expect(streamBar(parseProgram("", false))).toBe(0);
  });

  it("falls back when parts arrive out of bar order (chords for every bar, then bass from bar 1)", () => {
    const blockOrder = `root = Song("t", 90, "C", "major", 4, [], [
  Chord("C", 1, 1, 4),
  Chord("F", 2, 1, 4),
  Chord("G", 3, 1, 4),
  Chord("C", 4, 1, 4),
  Note("bass", "C2", 1, 1, 4),
`;
    expect(streamBar(parseProgram(blockOrder, false))).toBe(1);
  });
});
