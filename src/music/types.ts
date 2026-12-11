export type Instrument = "piano" | "guitar" | "bass" | "drums";

export const INSTRUMENTS: readonly Instrument[] = ["piano", "guitar", "bass", "drums"];

/** One scheduled sound. `id = ${instrument}:${midi}:${startBeat}`. */
export interface NoteEvent {
  id: string;
  instrument: Instrument;
  midi: number;
  /** 0-based, in beats from the start of the song (4/4). */
  startBeat: number;
  lengthBeats: number;
  /** 0..1 */
  velocity: number;
  /** Placeholder generated while the AI falls behind playback. */
  filler?: boolean;
}

export interface SongHeader {
  title: string;
  bpm: number;
  key: string;
  scale: string;
  bars: number;
}

export type Lever = "tempo" | "loudness" | "brightness" | "space" | "swing" | "density";

export const LEVERS: readonly Lever[] = ["tempo", "loudness", "brightness", "space", "swing", "density"];

export type Texture = "rain" | "crackle";

export const TEXTURES: readonly Texture[] = ["rain", "crackle"];

export interface LeverPull {
  lever: Lever | Texture;
  dir: 1 | -1;
}

export interface KnobSpec {
  kind: "knob" | "toggle";
  label: string;
  /** knob 0..100, toggle 0 | 1 */
  value: number;
  levers: LeverPull[];
  /** Added mid-song in response to something the listener said. */
  added?: boolean;
  /** The value at which this control leaves the song at its written tempo, when that isn't the usual middle (knob) or off (toggle). */
  tempoRest?: number;
}

/** How loud the listener wants each player: 0 is silent, 1 the usual. */
export type Volumes = Readonly<Record<Instrument, number>>;
export const USUAL_VOLUMES: Volumes = { piano: 1, guitar: 1, bass: 1, drums: 1 };
export const MAX_VOLUME = 1.5;

export interface MixState {
  tempoScale: number;
  gainDb: number;
  filterHz: number;
  reverbWet: number;
  swing: number;
  density: number;
  /** Players sitting out. */
  out: readonly Instrument[];
  volumes: Volumes;
  /** 0..1 */
  rain: number;
  /** 0..1 */
  crackle: number;
}

export function eventId(instrument: Instrument, midi: number, startBeat: number): string {
  return `${instrument}:${midi}:${startBeat}`;
}
