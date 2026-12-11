import { describe, expect, it } from "vitest";
import { castFrom, DEFAULT_CAST } from "@/band/sounds";
import { sadExample } from "@/lang/fixtures/sad";
import { parseProgram } from "@/lang/parse";
import { formatLevers, parseLevers } from "@/levers/levers";
import { CHORD_INTERVALS, expandAll } from "@/music/expand";
import type { NoteEvent, SongHeader } from "@/music/types";
import { ev } from "@/test/helpers";
import { songProgram } from "./program";

const song = (parts: string[], opening = 'Song("Test", 90, "C", "major", 8', controls = "") => `root = ${opening}, [${controls}], [\n${parts.join(",\n")}\n])\n`;
const qualities = Object.keys(CHORD_INTERVALS);
const note = (bar: number, beat: number, length: number, pitch = "E4") => `Note("piano", "${pitch}", ${bar}, ${beat}, ${length}, 0.63)`;
const beat = (bar: number, repeat = 1, kick = "x...x...x...x...") => `DrumPattern(${bar}, ${repeat}, "${kick}", "....x.......x...", "x.x.x.x.x.x.x.x.")`;

const songs: Record<string, string> = {
  "the sad one": sadExample,
  "every chord, strummed and not": song(
    qualities.flatMap((q, i) => [`Chord("F#${q}", ${i + 1}, 1, 2, true)`, `Chord("Bb${q}", ${i + 1}, 3, 1.5, false)`]),
    `Song("Test", 90, "C", "major", ${qualities.length}`,
  ),
  "two chords at once that share a note": song(['Chord("C", 1, 1, 4, false)', 'Chord("Em", 1, 1, 2, false)', 'Chord("C", 2, 1, 3, false)', 'Chord("Am", 2, 1, 3, false)']),
  "a shared note as long as the smaller chord": song(['Chord("Edim", 1, 2, 0.25, false)', 'Chord("Bb9", 1, 2, 1, false)']),
  "two strummed chords at once": song(['Chord("C", 1, 1, 4, true)', 'Chord("Em7", 1, 1, 2, true)']),
  "two close strummed chords": song(['Chord("C", 1, 1, 0.25, true)', 'Chord("G", 1, 1.17, 0.5, true)']),
  "thirds of a beat": song(['Chord("Dm7", 2, 2.3333333, 0.6666667, true)', note(2, 1 + 1 / 3, 1 / 3), note(2, 1 + 2 / 3, 1 / 3), note(3, 4 + 2 / 3, 1 / 3)]),
  "accents, and drums that rest for a bar": song([beat(1, 2, "X..xx...X......x"), beat(4, 3), 'DrumPattern(7, 1, "................", "................", "X...............")']),
  "seventy bars of one beat": song([beat(1, 64), beat(65, 6)], 'Song("Test", 90, "C", "major", 70'),
  "no drums, and a note longer than its bar": song([note(1, 4, 9.5), 'Chord("G7", 1, 1, 12, true)', 'Note("bass", "Eb2", 1, 1, 4, 1)']),
  "awkward words": song([note(1, 1, 1)], 'Song("He said \\"no\\" \\\\ left", 71.5, "Bb", "dorian", 3', 'Player("violin"), Knob("a \\"quoted\\" \\\\ ache", "tempo:-,space:+", 37.5), Toggle("on", "swing:+", true), Toggle("off", "density:-", false)'),
};

const heard = (events: NoteEvent[]) =>
  events.map((e) => [e.instrument, e.midi, e.startBeat.toFixed(3), e.lengthBeats.toFixed(3), e.velocity.toFixed(3)].join(" ")).sort();

describe("songProgram", () => {
  it.each(Object.entries(songs))("plays back exactly: %s", (_name, source) => {
    const p = parseProgram(source, true);
    const events = expandAll(p);
    expect(events.length).toBeGreaterThan(0);
    const back = parseProgram(songProgram(p.header!, castFrom(p.players), p.knobs, events), true);
    expect(heard(expandAll(back))).toEqual(heard(events));
    expect(back.header).toEqual(p.header);
    expect(back.knobs).toEqual(p.knobs);
    expect(back.players).toHaveLength(4);
    expect(castFrom(back.players)).toEqual(castFrom(p.players));
    expect(back.errors).toEqual([]);
  });

  const header: SongHeader = { title: "Test", bpm: 90, key: "C", scale: "major", bars: 8 };

  it("writes a beat that goes round once, with how often", () => {
    const events = expandAll(parseProgram(song([beat(1, 3), beat(4, 5)]), true));
    const program = songProgram(header, DEFAULT_CAST, [], events);
    expect(program.match(/DrumPattern/g)).toHaveLength(1);
    expect(program).toContain("DrumPattern(1, 8, ");
  });

  it("leaves out what only filled a hole, and writes an empty song for the desk alone", () => {
    const program = songProgram(header, DEFAULT_CAST, [], [{ ...ev("piano", 60, 0), filler: true }]);
    expect(expandAll(parseProgram(program, true))).toEqual([]);
    expect(parseProgram(program, true).header).toEqual(header);
  });
});

describe("formatLevers", () => {
  it("is what parseLevers reads", () => {
    expect(formatLevers(parseLevers("tempo:-, space:+"))).toBe("tempo:-,space:+");
  });
});
