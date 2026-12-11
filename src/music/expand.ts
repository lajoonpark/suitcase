import type { ChordProps, DrumPatternProps, NoteProps } from "@/lang/library";
import type { ParsedProgram } from "@/lang/parse";
import { pitchToMidi, toStartBeat } from "./pitch";
import { eventId, type Instrument, type NoteEvent } from "./types";

const DEFAULT_VELOCITY = 0.7;
const MIN_LENGTH = 0.25;
const STRUM_STEP = 0.03;
const STEPS_PER_BAR = 16;
const MAX_REPEAT = 64;

export const DRUM_MIDI = { kick: 36, snare: 38, hat: 42 } as const;

/** Chord quality suffix -> semitone intervals above the root. */
export const CHORD_INTERVALS: Record<string, number[]> = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  "7": [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  add9: [0, 4, 7, 14],
  "5": [0, 7],
  "6": [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  "9": [0, 4, 7, 10, 14],
  m9: [0, 3, 7, 10, 14],
};
const CHORD_RE = /^([A-G][#b]?)(.*?)(\/[A-G][#b]?)?$/;

const round = (x: number) => Math.round(x * 1000) / 1000;

function normalizeVelocity(v: number | undefined): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return DEFAULT_VELOCITY;
  const scaled = v > 1 ? v / 127 : v;
  return Math.min(1, Math.max(0, scaled));
}

/** Longest note or chord, in beats: four bars. */
const MAX_LENGTH = 16;

function normalizeLength(length: number): number {
  return Number.isFinite(length) && length > 0 ? Math.min(length, MAX_LENGTH) : MIN_LENGTH;
}

/** 0-based start beat, or null when bar/beat is out of range. */
function startOf(bar: number, beat: number): number | null {
  if (!Number.isInteger(bar) || bar < 1) return null;
  if (!Number.isFinite(beat) || beat < 1 || beat >= 5) return null;
  return toStartBeat(bar, beat);
}

function makeEvent(instrument: Instrument, midi: number, startBeat: number, lengthBeats: number, velocity: number): NoteEvent {
  return { id: eventId(instrument, midi, startBeat), instrument, midi, startBeat, lengthBeats, velocity };
}

export function expandNote(p: NoteProps): NoteEvent | null {
  const midi = pitchToMidi(p.pitch);
  const start = startOf(p.bar, p.beat);
  if (midi === null || midi < 0 || midi > 127 || start === null) return null;
  return makeEvent(p.instrument, midi, start, normalizeLength(p.length), normalizeVelocity(p.velocity));
}

export function expandChord(p: ChordProps): NoteEvent[] {
  const m = CHORD_RE.exec(p.symbol.trim());
  const start = startOf(p.bar, p.beat);
  if (!m || start === null) return [];
  const intervals = CHORD_INTERVALS[m[2]];
  const rootMidi = pitchToMidi(`${m[1]}3`);
  if (!intervals || rootMidi === null) return [];
  const root = 48 + ((rootMidi - 48 + 12) % 12); // keep the root inside MIDI 48-59 (Cb, B#)
  const length = normalizeLength(p.length);
  return intervals.map((interval, i) => {
    const offset = p.strum ? round(i * STRUM_STEP) : 0;
    return makeEvent("guitar", root + interval, round(start + offset), Math.max(MIN_LENGTH, length - offset), DEFAULT_VELOCITY);
  });
}

function stepVelocity(step: string): number | null {
  if (step === "X") return 1;
  if (step === "x") return 0.8;
  return null;
}

export function expandDrums(p: DrumPatternProps): NoteEvent[] {
  const first = startOf(p.fromBar, 1);
  if (first === null) return [];
  const repeat = Number.isFinite(p.repeat) ? Math.min(MAX_REPEAT, Math.max(1, Math.round(p.repeat))) : 1;
  const lanes: [string, number][] = [
    [p.kick, DRUM_MIDI.kick],
    [p.snare, DRUM_MIDI.snare],
    [p.hat, DRUM_MIDI.hat],
  ];
  const events: NoteEvent[] = [];
  for (let r = 0; r < repeat; r++) {
    for (const [pattern, midi] of lanes) {
      const steps = (pattern ?? "").padEnd(STEPS_PER_BAR, ".").slice(0, STEPS_PER_BAR);
      for (let i = 0; i < STEPS_PER_BAR; i++) {
        const velocity = stepVelocity(steps[i]);
        if (velocity === null) continue;
        events.push(makeEvent("drums", midi, first + r * 4 + i * 0.25, 0.25, velocity));
      }
    }
  }
  return events;
}

/** Every playable event in the program, unique by id (first occurrence wins). */
export function expandAll(p: ParsedProgram): NoteEvent[] {
  const byId = new Map<string, NoteEvent>();
  const add = (e: NoteEvent | null) => {
    if (e && !byId.has(e.id)) byId.set(e.id, e);
  };
  p.drums.forEach((d) => expandDrums(d).forEach(add));
  p.chords.forEach((c) => expandChord(c).forEach(add));
  p.notes.forEach((n) => add(expandNote(n)));
  return [...byId.values()];
}
