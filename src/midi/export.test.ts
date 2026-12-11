import { Midi } from "@tonejs/midi";
import { describe, expect, it } from "vitest";
import { DEFAULT_CAST } from "@/band/sounds";
import { sadExample } from "@/lang/fixtures/sad";
import { parseProgram } from "@/lang/parse";
import { applyLevers, NEUTRAL_MIX, swingOffset } from "@/levers/levers";
import { expandAll } from "@/music/expand";
import { USUAL_VOLUMES } from "@/music/types";
import { ev, k } from "@/test/helpers";
import { exportMidi, songFileName } from "./export";

const program = parseProgram(sadExample, true);
const header = program.header!;
const events = expandAll(program);
const lonely = applyLevers([k("loneliness", 100, "tempo:-")]);

describe("exportMidi", () => {
  const midi = new Midi(exportMidi(events, header, lonely));

  it("writes one named track per instrument, drums on channel 10", () => {
    expect(midi.tracks.map((t) => t.name).sort()).toEqual(["Acoustic guitar", "Drum kit", "Electric bass", "Upright piano"]);
    expect(midi.tracks.find((t) => t.name === "Drum kit")!.channel).toBe(9);
  });

  it("says which instrument plays each track", () => {
    const cast = { ...DEFAULT_CAST, piano: "violin", guitar: "harp" } as const;
    const midi = new Midi(exportMidi(events, header, NEUTRAL_MIX, cast));
    expect(midi.tracks.map((t) => [t.name, t.instrument.number])).toEqual([["Violin", 40], ["Harp", 46], ["Electric bass", 33], ["Drum kit", 0]]);
  });

  it("leaves out a player who sits out", () => {
    const midi = new Midi(exportMidi(events, header, { ...NEUTRAL_MIX, out: ["bass"] }));
    expect(midi.tracks.map((t) => t.name)).not.toContain("Electric bass");
  });

  it("sets each track's volume once the listener has changed one, and leaves room to go up", () => {
    const volumeOf = (volumes: typeof USUAL_VOLUMES) =>
      new Midi(exportMidi(events, header, { ...NEUTRAL_MIX, volumes })).tracks.map((t) => t.controlChanges[7]?.map((c) => Math.round(c.value * 127))[0]);
    expect(volumeOf(USUAL_VOLUMES)).toEqual([undefined, undefined, undefined, undefined]);
    expect(volumeOf({ ...USUAL_VOLUMES, bass: 0, drums: 1.5 })).toEqual([84, 84, 0, 127]);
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
    const note = midi.tracks.find((t) => t.name === "Upright piano")!.notes[0];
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

  it("swings off-beat notes the way the band does, and leaves the beat alone", () => {
    const out = new Midi(exportMidi([ev("piano", 60, 0.5, 0.25), ev("piano", 62, 1)], header, { ...NEUTRAL_MIX, swing: 0.5 }));
    const { ppq } = out.header;
    expect(out.tracks[0].notes.map((n) => n.ticks)).toEqual([Math.round((0.5 + swingOffset(0.5, 0.5)) * ppq), ppq]);
    expect(out.tracks[0].notes[0].ticks).toBeGreaterThan(0.5 * ppq);
  });

  it("ends a swung note before the same pitch plays again, or its note-off would cut that one short", () => {
    const eighths = [0, 0.5, 1, 1.5].map((beat) => ev("bass", 40, beat, 0.5));
    const out = new Midi(exportMidi(eighths, header, { ...NEUTRAL_MIX, swing: 0.5 }));
    const notes = out.tracks[0].notes;
    expect(notes).toHaveLength(4);
    for (let i = 1; i < notes.length; i++) expect(notes[i - 1].ticks + notes[i - 1].durationTicks).toBeLessThanOrEqual(notes[i].ticks);
    expect(notes.at(-1)!.durationTicks).toBe(0.5 * out.header.ppq);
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

describe("songFileName", () => {
  it("slugs the song title", () => {
    expect(songFileName("Empty Rooms!", "mid")).toBe("suitcase-empty-rooms.mid");
    expect(songFileName("", "wav")).toBe("suitcase-song.wav");
  });
});
