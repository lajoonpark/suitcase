import { describe, expect, it } from "vitest";
import { sadExample } from "@/lang/fixtures/sad";
import { parseProgram } from "@/lang/parse";
import { expandAll, expandChord, expandDrums, expandNote } from "./expand";

describe("expandNote", () => {
  it("converts bar/beat to a start beat with a default velocity", () => {
    expect(expandNote({ instrument: "piano", pitch: "A4", bar: 2, beat: 1.5, length: 1 })).toMatchObject({
      midi: 69,
      startBeat: 4.5,
      lengthBeats: 1,
      velocity: 0.7,
      id: "piano:69:4.5",
    });
  });

  it("skips invalid pitches", () => {
    expect(expandNote({ instrument: "piano", pitch: "H4", bar: 1, beat: 1, length: 1 })).toBeNull();
  });

  it("normalizes zero length and MIDI-style velocity", () => {
    expect(expandNote({ instrument: "bass", pitch: "A2", bar: 1, beat: 1, length: 0, velocity: 100 })).toMatchObject({
      lengthBeats: 0.25,
      velocity: 100 / 127,
    });
  });

  it("caps runaway lengths at four bars", () => {
    expect(expandNote({ instrument: "piano", pitch: "A4", bar: 1, beat: 1, length: 1e9 })?.lengthBeats).toBe(16);
    expect(expandChord({ symbol: "Am", bar: 1, beat: 1, length: 1e9 }).every((e) => e.lengthBeats <= 16)).toBe(true);
  });

  it("skips pitches outside the MIDI range", () => {
    expect(expandNote({ instrument: "piano", pitch: "B9", bar: 1, beat: 1, length: 1 })).toBeNull();
    expect(expandNote({ instrument: "piano", pitch: "Cb-1", bar: 1, beat: 1, length: 1 })).toBeNull();
    expect(expandNote({ instrument: "piano", pitch: "G9", bar: 1, beat: 1, length: 1 })?.midi).toBe(127);
  });

  it("skips beats outside the bar", () => {
    expect(expandNote({ instrument: "piano", pitch: "A4", bar: 1, beat: 5, length: 1 })).toBeNull();
    expect(expandNote({ instrument: "piano", pitch: "A4", bar: 1, beat: 0.5, length: 1 })).toBeNull();
  });
});

describe("expandChord", () => {
  it("voices chords with the root in octave 3", () => {
    expect(expandChord({ symbol: "Am", bar: 3, beat: 1, length: 4 }).map((e) => e.midi)).toEqual([57, 60, 64]);
    expect(expandChord({ symbol: "Cmaj7", bar: 1, beat: 1, length: 4 }).map((e) => e.midi)).toEqual([48, 52, 55, 59]);
  });

  it("staggers strummed strings", () => {
    expect(expandChord({ symbol: "Am", bar: 1, beat: 1, length: 4, strum: true }).map((e) => e.startBeat)).toEqual([
      0, 0.03, 0.06,
    ]);
  });

  it("returns nothing for unknown chords and ignores slash bass", () => {
    expect(expandChord({ symbol: "Xq9", bar: 1, beat: 1, length: 4 })).toEqual([]);
    expect(expandChord({ symbol: "C/G", bar: 1, beat: 1, length: 4 }).map((e) => e.midi)).toEqual([48, 52, 55]);
  });
});

describe("expandDrums", () => {
  const d = expandDrums({
    fromBar: 2,
    repeat: 2,
    kick: "x...x...x...x...",
    snare: "....X.......X...",
    hat: "x.x.x.x.x.x.x.x",
  });

  it("repeats one bar of 16 steps", () => {
    expect(d.filter((e) => e.midi === 36)).toHaveLength(8);
    expect(d.filter((e) => e.midi === 38)[0]).toMatchObject({ startBeat: 5, velocity: 1 });
    expect(Math.min(...d.map((e) => e.startBeat))).toBe(4);
  });

  it("pads short patterns", () => {
    expect(d.filter((e) => e.midi === 42)).toHaveLength(16);
  });
});

describe("expandAll", () => {
  it("expands every valid part of the fixture and skips the bad note", () => {
    const program = parseProgram(sadExample, true);
    const events = expandAll(program);
    const pianoNotes = program.notes.filter((n) => n.instrument === "piano").length;
    expect(events.filter((e) => e.instrument === "piano")).toHaveLength(pianoNotes - 1);
    expect(events.filter((e) => e.instrument === "guitar").length).toBeGreaterThanOrEqual(24);
    expect(events.filter((e) => e.instrument === "drums").length).toBeGreaterThan(0);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
  });
});
