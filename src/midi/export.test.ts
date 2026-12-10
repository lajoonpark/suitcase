import { Midi } from "@tonejs/midi";
import { describe, expect, it } from "vitest";
import { sadExample } from "@/lang/fixtures/sad";
import { parseProgram } from "@/lang/parse";
import { applyLevers, NEUTRAL_MIX } from "@/levers/levers";
import { expandAll } from "@/music/expand";
import { ev, k } from "@/test/helpers";
import { exportMidi, midiFileName } from "./export";

const program = parseProgram(sadExample, true);
const header = program.header!;
const events = expandAll(program);
const lonely = applyLevers([k("loneliness", 100, "tempo:-")]);

describe("exportMidi", () => {
  const midi = new Midi(exportMidi(events, header, lonely));

  it("writes one named track per instrument, drums on channel 10", () => {
    expect(midi.tracks.map((t) => t.name).sort()).toEqual(["Bass", "Drums", "Guitar", "Piano"]);
    expect(midi.tracks.find((t) => t.name === "Drums")!.channel).toBe(9);
  });

  it("records the key as text, never as a (mis-encoded) key signature", () => {
    expect(midi.header.keySignatures).toHaveLength(0);
    expect(midi.header.meta.map((m) => m.text)).toContain("Key: A minor");
  });

  it("uses the knob-adjusted tempo", () => {
    expect(midi.header.tempos[0].bpm).toBeCloseTo(header.bpm * Math.SQRT1_2, 1);
  });

  it("keeps note pitches and positions", () => {
    const firstPiano = events.filter((e) => e.instrument === "piano").sort((a, b) => a.startBeat - b.startBeat)[0];
    const note = midi.tracks.find((t) => t.name === "Piano")!.notes[0];
    expect(note.midi).toBe(firstPiano.midi);
    expect(note.ticks).toBe(firstPiano.startBeat * midi.header.ppq);
  });

  it("leaves out filler and density-dropped hats, and only writes present instruments", () => {
    const filler = { ...ev("piano", 72, 0), filler: true };
    const offHat = ev("drums", 42, 0.25);
    const out = new Midi(exportMidi([ev("piano", 60, 0), filler, offHat], header, { ...NEUTRAL_MIX, density: 0 }));
    expect(out.tracks).toHaveLength(1);
    expect(out.tracks[0].notes.map((n) => n.midi)).toEqual([60]);
  });

  it("scales velocity by loudness", () => {
    const quiet = new Midi(exportMidi([ev("piano", 60, 0)], header, { ...NEUTRAL_MIX, gainDb: -6 }));
    expect(quiet.tracks[0].notes[0].velocity).toBeCloseTo(0.7 * 10 ** (-6 / 20), 1);
    const loud = new Midi(exportMidi([{ ...ev("piano", 60, 0), velocity: 0.9 }], header, { ...NEUTRAL_MIX, gainDb: 6 }));
    expect(loud.tracks[0].notes[0].velocity).toBeLessThanOrEqual(1);
  });

  it("never turns a very quiet note into a silent one", () => {
    const out = new Midi(exportMidi([{ ...ev("piano", 60, 0), velocity: 0.05 }], header, { ...NEUTRAL_MIX, gainDb: -40 }));
    expect(out.tracks[0].notes[0].velocity).toBeGreaterThanOrEqual(1 / 127);
  });
});

describe("midiFileName", () => {
  it("slugs the song title", () => {
    expect(midiFileName("Empty Rooms!")).toBe("suitcase-empty-rooms.mid");
    expect(midiFileName("")).toBe("suitcase-song.mid");
  });
});
