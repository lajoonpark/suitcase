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
});

describe("streamBar", () => {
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
