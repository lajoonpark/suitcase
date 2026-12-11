import { describe, expect, it } from "vitest";
import { sadExample } from "@/lang/fixtures/sad";
import { parseProgram } from "@/lang/parse";
import { CHORD_INTERVALS, expandAll, expandChord, expandDrums, expandNote } from "./expand";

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
  const keys = (symbol: string) => expandChord({ symbol, bar: 1, beat: 1, length: 4 }).map((e) => e.midi);

  it("plays every chord in the same octave, with sevenths and ninths on top", () => {
    expect(keys("Am")).toEqual([52, 57, 60]); // E A C
    expect(keys("Cmaj7")).toEqual([52, 55, 60, 71]); // E G C, and B above
    expect(keys("G5")).toEqual([55, 62]); // a fifth keeps its root below
  });

  it("moves from chord to chord by small steps, not by jumping", () => {
    const loops = [["Am", "F", "C", "G"], ["C", "G", "Am", "F"], ["Dm", "Bb", "F", "C"], ["Em", "C", "G", "D"]];
    for (const loop of loops) {
      for (const [i, symbol] of loop.entries()) {
        const [from, to] = [keys(symbol), keys(loop[(i + 1) % loop.length])];
        for (const key of to) expect(Math.min(...from.map((k) => Math.abs(k - key)))).toBeLessThanOrEqual(3);
      }
    }
  });

  it("has no two keys of a chord right next to each other, in any key", () => {
    for (const quality of Object.keys(CHORD_INTERVALS)) {
      for (const root of ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]) {
        const played = keys(root + quality);
        expect(played).toHaveLength(CHORD_INTERVALS[quality].length);
        expect(played.every((k, i) => i === 0 || k - played[i - 1] >= 2), root + quality).toBe(true);
      }
    }
  });

  it("staggers strummed strings", () => {
    expect(expandChord({ symbol: "Am", bar: 1, beat: 1, length: 4, strum: true }).map((e) => e.startBeat)).toEqual([
      0, 0.03, 0.06,
    ]);
  });

  it("returns nothing for unknown chords and ignores slash bass", () => {
    expect(expandChord({ symbol: "Xq9", bar: 1, beat: 1, length: 4 })).toEqual([]);
    expect(expandChord({ symbol: "C/G", bar: 1, beat: 1, length: 4 }).map((e) => e.midi)).toEqual([52, 55, 60]);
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
