import { pitchToMidi } from "./pitch";

const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
const MODES = ["major", "dorian", "phrygian", "lydian", "mixolydian", "minor", "locrian"];
/** Other names for a mode, and scales that leave out or raise notes of one. */
const SAME_AS: Record<string, string> = {
  ionian: "major",
  aeolian: "minor",
  "natural minor": "minor",
  "major pentatonic": "major",
  "pentatonic major": "major",
  "minor pentatonic": "minor",
  "pentatonic minor": "minor",
};
const RAISED: Record<string, number[]> = {
  "harmonic minor": [0, 2, 3, 5, 7, 8, 11],
  "melodic minor": [0, 2, 3, 5, 7, 9, 11],
};

/** "F#" -> 6. Null for anything that is not a note name. */
export function pitchClass(name: string): number | null {
  const midi = pitchToMidi(`${name}4`);
  return midi === null ? null : midi % 12;
}

/** Semitones of the seven steps of a scale above its tonic. Null when we don't know it. */
export function scaleSteps(scale: string): number[] | null {
  const name = scale.trim().toLowerCase();
  if (RAISED[name]) return RAISED[name];
  const mode = MODES.indexOf(SAME_AS[name] ?? name);
  if (mode < 0) return null;
  return MAJOR_STEPS.map((_, i) => MAJOR_STEPS[(mode + i) % 7] + (mode + i >= 7 ? 12 : 0) - MAJOR_STEPS[mode]);
}

/** The pitch classes of a key. Null when we don't know the key or the scale. */
export function notesOfKey(key: string, scale: string): Set<number> | null {
  const tonic = pitchClass(key.trim());
  const steps = scaleSteps(scale);
  return tonic === null || !steps ? null : new Set(steps.map((s) => (tonic + s) % 12));
}
