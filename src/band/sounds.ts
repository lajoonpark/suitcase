import { INSTRUMENTS, type Instrument } from "@/music/types";

/**
 * What the four players can hold. An `Instrument` is a chair in the band
 * (melody, chords, bass, drums) and keeps its place and colour; a `Sound` is
 * what the player in it brought along today.
 */
export const SOUND_NAMES = [
  "upright piano",
  "music box",
  "violin",
  "acoustic guitar",
  "electric guitar",
  "harp",
  "electric bass",
  "upright bass",
  "synth bass",
  "drum kit",
  "brushes",
  "drum machine",
] as const;

export type Sound = (typeof SOUND_NAMES)[number];
export type Cast = Record<Instrument, Sound>;

/** Its chair, and its General MIDI number counted from 0 (for drums: the kit on channel 10). */
const SOUNDS: Record<Sound, { chair: Instrument; program: number }> = {
  "upright piano": { chair: "piano", program: 0 },
  "music box": { chair: "piano", program: 10 },
  violin: { chair: "piano", program: 40 },
  "acoustic guitar": { chair: "guitar", program: 25 },
  "electric guitar": { chair: "guitar", program: 27 },
  harp: { chair: "guitar", program: 46 },
  "electric bass": { chair: "bass", program: 33 },
  "upright bass": { chair: "bass", program: 32 },
  "synth bass": { chair: "bass", program: 38 },
  "drum kit": { chair: "drums", program: 0 },
  brushes: { chair: "drums", program: 40 },
  "drum machine": { chair: "drums", program: 25 },
};

export const DEFAULT_CAST: Cast = { piano: "upright piano", guitar: "acoustic guitar", bass: "electric bass", drums: "drum kit" };

/** What each chair does in a song, in the words the listener and the AI use. */
export const CHAIR_NAMES: Record<Instrument, string> = { piano: "melody", guitar: "chords", bass: "bass", drums: "drums" };

export const chairOf = (sound: Sound): Instrument => SOUNDS[sound].chair;
export const gmProgram = (sound: Sound): number => SOUNDS[sound].program;

/** The sounds one chair can have, its default first. */
export const soundsFor = (chair: Instrument): Sound[] => SOUND_NAMES.filter((s) => chairOf(s) === chair);

/** The last sound named for a chair wins; a chair nobody named keeps its default. */
export function castFrom(sounds: readonly Sound[]): Cast {
  const cast = { ...DEFAULT_CAST };
  for (const sound of sounds) cast[chairOf(sound)] = sound;
  return cast;
}

/** The whole band, in the order it is always listed: melody, chords, bass, drums. */
export const playersOf = (cast: Cast): Sound[] => INSTRUMENTS.map((chair) => cast[chair]);
