import type { ChordProps, NoteProps } from "@/lang/library";
import { chordNotes } from "./expand";
import { midiToPitch, pitchToMidi, toStartBeat } from "./pitch";
import { notesOfKey } from "./scale";

/** A note this short between two beats is on its way somewhere: it may be outside the key. */
const PASSING_BEATS = 0.5;
/** A note this long is heard against the chord, not in passing. */
const HELD_BEATS = 2;

/**
 * Puts right what the AI plays wrong. Feed it the chords and notes of an answer
 * in writing order. It only goes by what came before, so a note comes out the
 * same however much of the answer has arrived: once it flies, it can't change.
 *
 * What is meant stays: the notes of the chord that sounds (the G# of an E in A
 * minor) and short notes between the beats. Other notes outside the key move to
 * the nearest one in it, and a long note that grinds a semitone above a note of
 * the chord settles onto it. In a scale we don't know, nothing is touched.
 */
export function tuner(key: string, scale: string): { chord(c: ChordProps): void; note(n: NoteProps): NoteProps } {
  const inKey = notesOfKey(key, scale);
  const chords: { from: number; to: number; notes: Set<number> }[] = [];

  /** The notes of the chords that sound at this beat. */
  const sounding = (beat: number) => new Set(chords.filter((c) => c.from <= beat && beat < c.to).flatMap((c) => [...c.notes]));

  return {
    chord(c) {
      const notes = chordNotes(c.symbol);
      const from = toStartBeat(c.bar, c.beat);
      if (notes) chords.push({ from, to: from + c.length, notes });
    },
    note(n) {
      const midi = pitchToMidi(n.pitch);
      if (!inKey || midi === null) return n;
      const start = toStartBeat(n.bar, n.beat);
      const chord = sounding(start);
      const fits = (m: number) => chord.has(((m % 12) + 12) % 12);
      if (fits(midi)) return n;

      let to = midi;
      if (!inKey.has(midi % 12)) {
        if (n.length <= PASSING_BEATS && !Number.isInteger(n.beat)) return n;
        // Every note outside a seven-note scale has one in it right below or above. A note of the chord goes first.
        to = [midi - 1, midi + 1].filter((m) => inKey.has(((m % 12) + 12) % 12)).sort((a, b) => Number(fits(b)) - Number(fits(a)))[0] ?? midi;
      }
      if (n.length >= HELD_BEATS && !fits(to) && fits(to - 1)) to -= 1;
      return to === midi ? n : { ...n, pitch: midiToPitch(to) };
    },
  };
}
