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

/** The root's pitch class and the intervals above it. Null for a chord we don't know. */
function readChord(symbol: string): { root: number; intervals: number[] } | null {
  const m = CHORD_RE.exec(symbol.trim());
  const intervals = m && CHORD_INTERVALS[m[2]];
  const rootMidi = m && pitchToMidi(`${m[1]}3`);
  return intervals && rootMidi !== null ? { root: rootMidi % 12, intervals } : null;
}

/** The pitch classes of a chord. Null for a chord we don't know. */
export function chordNotes(symbol: string): Set<number> | null {
  const chord = readChord(symbol);
  return chord && new Set(chord.intervals.map((i) => (chord.root + i) % 12));
}

/** The three notes that make the chord lie in the octave from E3, whatever the chord... */
const CORE_FROM = 52;
/** ...and sevenths and ninths in the octave from C4, above them. */
const COLOUR_FROM = 60;
const POWER_FROM = 48;

const inOctaveFrom = (low: number, pitchClass: number) => low + ((((pitchClass - low) % 12) + 12) % 12);

/**
 * The keys a chord is played on, low to high. Every chord stays in the same
 * octave, so from one to the next each voice moves a step or stays where it is,
 * instead of the whole hand jumping. The bass player has the root.
 */
function voicing({ root, intervals }: { root: number; intervals: number[] }): number[] {
  // Two notes a fifth apart only sound strong with the root below.
  if (intervals.length < 3) return intervals.map((i) => inOctaveFrom(POWER_FROM, root) + i);
  const keys = intervals.slice(0, 3).map((i) => inOctaveFrom(CORE_FROM, (root + i) % 12));
  for (const interval of intervals.slice(3)) {
    const key = inOctaveFrom(COLOUR_FROM, (root + interval) % 12);
    // Two keys right next to each other grind.
    keys.push(keys.some((k) => Math.abs(k - key) < 2) ? key + 12 : key);
  }
  return keys.sort((a, b) => a - b);
}

export function expandChord(p: ChordProps): NoteEvent[] {
  const chord = readChord(p.symbol);
  const start = startOf(p.bar, p.beat);
  if (!chord || start === null) return [];
  const length = normalizeLength(p.length);
  return voicing(chord).map((midi, i) => {
    const offset = p.strum ? round(i * STRUM_STEP) : 0;
    return makeEvent("guitar", midi, round(start + offset), Math.max(MIN_LENGTH, length - offset), DEFAULT_VELOCITY);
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
