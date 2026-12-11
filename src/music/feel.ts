import { DRUM_MIDI } from "./expand";
import { hash01 } from "./hash";
import type { Instrument, NoteEvent } from "./types";

/** At most this late (seconds): enough that two players never land on one instant, too little to sound late. */
const LOOSE_SEC: Record<Instrument, number> = { piano: 0.014, guitar: 0.01, bass: 0.008, drums: 0 };
/** Velocity goes up or down by at most this much from one note to the next. */
const UNEVEN = 0.05;

/** 0 on the beat, 1 on the eighth between beats, 2 on the sixteenths around it. */
function offBeat(startBeat: number): 0 | 1 | 2 {
  const sixteenth = Math.round(startBeat * 4);
  return sixteenth % 4 === 0 ? 0 : sixteenth % 2 === 0 ? 1 : 2;
}

/** Drums keep to a handful of velocities: an audio file records each one only once. */
function drumAccent(e: NoteEvent): number {
  if (e.velocity >= 1) return 1; // written as an accent
  const off = offBeat(e.startBeat);
  if (e.midi === DRUM_MIDI.hat) return [1, 0.7, 0.5][off];
  return [1, 0.95, 0.75][off];
}

/** Chords lean on the first and third beat. */
const chordAccent = (startBeat: number) => (offBeat(startBeat) ? 0.8 : Math.round(startBeat) % 2 === 0 ? 1 : 0.9);

/**
 * How a hand would play this note: not quite on the grid, and not as hard as the
 * one before. The same note always comes out the same, so a song sounds alike
 * every time it is played, live or in a file.
 */
export function touch(e: NoteEvent): { velocity: number; lateSec: number } {
  if (e.instrument === "drums") return { velocity: e.velocity * drumAccent(e), lateSec: 0 };
  const accent = e.instrument === "guitar" ? chordAccent(e.startBeat) : 1;
  const uneven = UNEVEN * (2 * hash01(`${e.id}:velocity`) - 1);
  return {
    velocity: Math.min(1, Math.max(0.05, e.velocity * accent + uneven)),
    lateSec: LOOSE_SEC[e.instrument] * hash01(`${e.id}:late`),
  };
}
