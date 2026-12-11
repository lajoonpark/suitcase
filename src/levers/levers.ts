import { DRUM_MIDI } from "@/music/expand";
import { hash01 } from "@/music/hash";
import { LEVERS, TEXTURES, USUAL_VOLUMES, type KnobSpec, type Lever, type LeverPull, type MixState, type NoteEvent, type Texture } from "@/music/types";

const isLever = (name: string): name is Lever => (LEVERS as readonly string[]).includes(name);
const isTexture = (name: string): name is Texture => (TEXTURES as readonly string[]).includes(name);

/** "tempo:-,space:+" -> [{lever:"tempo",dir:-1},{lever:"space",dir:1}]. Unknown levers and bad tokens are skipped. */
export function parseLevers(s: string): LeverPull[] {
  const pulls: LeverPull[] = [];
  for (const token of s.split(",")) {
    const m = /^\s*([a-z]+)\s*:\s*([+-])\s*$/i.exec(token);
    if (!m) continue;
    const name = m[1].toLowerCase();
    if (!isLever(name) && !isTexture(name)) continue;
    pulls.push({ lever: name, dir: m[2] === "+" ? 1 : -1 });
  }
  return pulls;
}

/** The other way round: "tempo:-,space:+". */
export const formatLevers = (pulls: LeverPull[]): string => pulls.map(({ lever, dir }) => `${lever}:${dir > 0 ? "+" : "-"}`).join(",");

const clamp1 = (x: number) => Math.min(1, Math.max(-1, x)) + 0; // + 0 turns -0 into 0
const clamp01 = (x: number) => Math.min(1, Math.max(0, x)) + 0;

/** How far the current controls push each lever in total, -1..1. */
export function leverSums(knobs: KnobSpec[]): Record<Lever, number> {
  const sums: Record<Lever, number> = { tempo: 0, loudness: 0, brightness: 0, space: 0, swing: 0, density: 0 };
  for (const knob of knobs) {
    const [usualRest, travel] = knob.kind === "knob" ? [50, 50] : [0, 1];
    for (const { lever, dir } of knob.levers) {
      if (!isLever(lever)) continue;
      const rest = lever === "tempo" ? (knob.tempoRest ?? usualRest) : usualRest;
      sums[lever] += ((knob.value - rest) / travel) * dir;
    }
  }
  for (const lever of LEVERS) sums[lever] = clamp1(sums[lever]);
  return sums;
}

/** How loud each texture layer is (0..1), straight from the controls that pull it. */
export function textureLevels(knobs: KnobSpec[]): Record<Texture, number> {
  const levels: Record<Texture, number> = { rain: 0, crackle: 0 };
  for (const knob of knobs) {
    const amount = knob.kind === "knob" ? knob.value / 100 : knob.value ? 1 : 0;
    for (const { lever, dir } of knob.levers) {
      if (isTexture(lever)) levels[lever] += amount * dir;
    }
  }
  for (const texture of TEXTURES) levels[texture] = clamp01(levels[texture]);
  return levels;
}

/** The listener's own fader adjustments, added to what the knobs do. */
export type Trims = Record<Lever, number>;

export const NO_TRIMS: Trims = { tempo: 0, loudness: 0, brightness: 0, space: 0, swing: 0, density: 0 };

/** How far each setting can go, bottom to top. Swing only goes up from nothing; density only down from full. */
const FADER_RANGE: Record<Lever, [number, number]> = {
  tempo: [-1, 1],
  loudness: [-1, 1],
  brightness: [-1, 1],
  space: [-1, 1],
  swing: [0, 1],
  density: [-1, 0],
};

const inRange = (lever: Lever, x: number) => Math.min(FADER_RANGE[lever][1], Math.max(FADER_RANGE[lever][0], x)) + 0;

/** Where a setting ends up: what the knobs can do to it plus the fader, kept within its range. */
function setting(lever: Lever, sum: number, trim: number): number {
  return inRange(lever, inRange(lever, sum) + trim);
}

/** Where a fader stands, 0 (bottom) to 1 (top). */
export function faderPosition(lever: Lever, knobs: KnobSpec[], trims: Trims): number {
  const [low, high] = FADER_RANGE[lever];
  return (setting(lever, leverSums(knobs)[lever], trims[lever]) - low) / (high - low);
}

/** The adjustment that puts a fader at `position` with the knobs where they are. */
export function trimFor(lever: Lever, position: number, knobs: KnobSpec[]): number {
  const [low, high] = FADER_RANGE[lever];
  return low + Math.min(1, Math.max(0, position)) * (high - low) - inRange(lever, leverSums(knobs)[lever]);
}

/** How far up the treble goes with brightness at the bottom, in the middle (where recordings sound like themselves) and at the top. */
const [DARKEST_HZ, USUAL_HZ, BRIGHTEST_HZ] = [600, 12000, 20000];

/** -1..1 to the frequency the sound is cut above. */
const filterFor = (brightness: number) =>
  brightness < 0 ? USUAL_HZ * (DARKEST_HZ / USUAL_HZ) ** -brightness : USUAL_HZ * (BRIGHTEST_HZ / USUAL_HZ) ** brightness;

/** The other way round. */
export const brightnessOf = (filterHz: number): number =>
  clamp1(filterHz < USUAL_HZ ? -Math.log(filterHz / USUAL_HZ) / Math.log(DARKEST_HZ / USUAL_HZ) : Math.log(filterHz / USUAL_HZ) / Math.log(BRIGHTEST_HZ / USUAL_HZ));

/** Turn the current controls into mix settings the audio engine understands, without the AI. */
export function applyLevers(knobs: KnobSpec[], trims: Trims = NO_TRIMS): MixState {
  const sums = leverSums(knobs);
  const textures = textureLevels(knobs);
  const at = (lever: Lever) => setting(lever, sums[lever], trims[lever]);
  const [t, l, b, s] = [at("tempo"), at("loudness"), at("brightness"), at("space")];
  return {
    tempoScale: 2 ** (0.5 * t),
    gainDb: 6 * l,
    filterHz: filterFor(b),
    reverbWet: 0.3 + 0.2 * s, // = 0.1 + 0.2(s+1), written to stay exact at s = 0
    swing: 0.5 * at("swing"),
    density: 1 + 0.5 * at("density"),
    out: [],
    volumes: USUAL_VOLUMES,
    rain: textures.rain,
    crackle: textures.crackle,
  };
}

export const NEUTRAL_MIX: MixState = applyLevers([]);

/** A hi-hat on an odd 16th: the only thing density thins. */
function isQuickHat(e: NoteEvent): boolean {
  return e.instrument === "drums" && e.midi === DRUM_MIDI.hat && Math.round(e.startBeat * 4) % 2 !== 0;
}

/** Density thins only off-beat (odd 16th) hi-hats; everything else always plays. */
export function keepAtDensity(e: NoteEvent, density: number): boolean {
  return !isQuickHat(e) || hash01(e.id) < density;
}

/** Offbeat 8ths (and 16ths, half as much) are pushed late by `swing` (0..0.5), in beats. */
export function swingOffset(startBeat: number, swing: number): number {
  if (swing <= 0) return 0;
  const frac = Math.round((((startBeat % 1) + 1) % 1) * 100) / 100;
  if (frac === 0.5) return swing / 3;
  if (frac === 0.25 || frac === 0.75) return swing / 6;
  return 0;
}

/**
 * The event as the band plays it under this mix: null when density drops it or
 * its player sits out, moved later when swing applies. Audio and the stage both use this, so what
 * you see is what you hear.
 */
export function performed(e: NoteEvent, mix: MixState): NoteEvent | null {
  if (mix.out.includes(e.instrument) || !keepAtDensity(e, mix.density)) return null;
  const offset = swingOffset(e.startBeat, mix.swing);
  return offset ? { ...e, startBeat: e.startBeat + offset } : e;
}

/** The faders with nothing to change in this song, and why. */
export function parkedFaders(events: NoteEvent[]): Partial<Record<Lever, string>> {
  if (events.length === 0) return {};
  const parked: Partial<Record<Lever, string>> = {};
  if (!events.some(isQuickHat)) parked.density = "No quick hi-hats to thin out";
  if (!events.some((e) => swingOffset(e.startBeat, 1) > 0)) parked.swing = "No off-beat notes to swing";
  return parked;
}
