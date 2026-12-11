const NOTE_OFFSETS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const PITCH_RE = /^([A-G])([#b]?)(-?\d)$/;

export const BEATS_PER_BAR = 4;

/** A song starts one silent bar early, so its first notes have time to fly onto the glass. */
export const LEAD_IN_BEATS = BEATS_PER_BAR;

/** "A4" -> 69. Returns null for anything that is not a valid pitch name. */
export function pitchToMidi(name: string): number | null {
  const m = PITCH_RE.exec(name.trim());
  if (!m) return null;
  const accidental = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  return (Number(m[3]) + 1) * 12 + NOTE_OFFSETS[m[1]] + accidental;
}

/** 61 -> "C#4" (sharps only). */
export function midiToPitch(midi: number): string {
  return `${SHARP_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/** 1-based bar + 1-based beat -> 0-based start beat. */
export function toStartBeat(bar: number, beat: number): number {
  return (bar - 1) * BEATS_PER_BAR + (beat - 1);
}

/** 0-based start beat -> 1-based bar. */
export function barOf(startBeat: number): number {
  return Math.floor(startBeat / BEATS_PER_BAR) + 1;
}
