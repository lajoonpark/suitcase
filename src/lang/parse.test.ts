import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseProgram } from "./parse";

const text = readFileSync("src/lang/fixtures/sad.lang", "utf8");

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
