import type { ToneAudioBuffer } from "tone";
import type { Sound } from "@/band/sounds";

export type ToneModule = typeof import("tone");
/** Recordings of one instrument, by the note they are of. */
export type SampleSet = Record<string, ToneAudioBuffer>;

interface Recorded {
  folder: string;
  /** Tone shifts the nearest recording to the pitch it needs. */
  notes: readonly string[];
  /** Seconds a note takes to die away once it is let go. */
  release: number;
  /** dB, so that the band is in balance. */
  volume: number;
}

/** The sounds that were recorded. The others are made in the browser (see voices.ts). */
export const RECORDED: Partial<Record<Sound, Recorded>> = {
  "upright piano": {
    folder: "piano",
    notes: ["C2", "F#2", "C3", "D#3", "F#3", "A3", "C4", "D#4", "F#4", "A4", "C5", "D#5", "F#5", "A5", "C6", "F#6", "C7"],
    release: 1.2,
    volume: -2,
  },
  violin: { folder: "violin", notes: ["C4", "G4", "C5", "G5", "C6"], release: 0.35, volume: -1 },
  "acoustic guitar": {
    folder: "guitar",
    notes: ["C3", "D#3", "F#3", "A3", "C4", "D#4", "F#4", "A4", "C5"],
    release: 0.8,
    volume: -9,
  },
  "electric guitar": {
    folder: "electric-guitar",
    notes: ["C3", "D#3", "F#3", "A3", "C4", "D#4", "F#4", "A4", "C5"],
    release: 0.6,
    volume: -5,
  },
  harp: { folder: "harp", notes: ["C3", "E3", "G3", "B3", "D4", "F4", "A4", "C5"], release: 1.6, volume: -11 },
  "electric bass": { folder: "bass", notes: ["E1", "A#1", "E2", "A#2", "E3"], release: 0.4, volume: -4 },
  "upright bass": {
    folder: "upright-bass",
    notes: ["F#1", "A#1", "D2", "F#2", "A2", "C#3", "E3", "G#3"],
    release: 0.4,
    volume: -5,
  },
};

export const needsSamples = (sound: Sound): boolean => sound in RECORDED;

/** "F#2" -> "Fs2.mp3" (the sample files' naming). */
const fileFor = (note: string) => `${note.replace("#", "s")}.mp3`;

/** Fetch and decode one instrument's recordings. Fails when any of them is missing. */
export async function loadSamples(tone: ToneModule, sound: Sound): Promise<SampleSet> {
  const { folder, notes } = RECORDED[sound]!;
  const buffers = await new Promise<import("tone").ToneAudioBuffers>((resolve, reject) => {
    const set = new tone.ToneAudioBuffers({
      urls: Object.fromEntries(notes.map((n) => [n, fileFor(n)])),
      baseUrl: `/samples/${folder}/`,
      onload: () => resolve(set),
      onerror: reject,
    });
  });
  return Object.fromEntries(notes.map((n) => [n, buffers.get(n)]));
}
