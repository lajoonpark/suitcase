import { DRUM_MIDI } from "@/music/expand";
import { LEVERS, type KnobSpec, type Lever, type LeverPull, type MixState, type NoteEvent } from "@/music/types";

/** "tempo:-,space:+" -> [{lever:"tempo",dir:-1},{lever:"space",dir:1}]. Unknown levers and bad tokens are skipped. */
export function parseLevers(s: string): LeverPull[] {
  const pulls: LeverPull[] = [];
  for (const token of s.split(",")) {
    const m = /^\s*([a-z]+)\s*:\s*([+-])\s*$/i.exec(token);
    if (!m) continue;
    const lever = m[1].toLowerCase() as Lever;
    if (!LEVERS.includes(lever)) continue;
    pulls.push({ lever, dir: m[2] === "+" ? 1 : -1 });
  }
  return pulls;
}

const clamp1 = (x: number) => Math.min(1, Math.max(-1, x)) + 0; // + 0 turns -0 into 0

/** How far the current controls push each lever in total, -1..1. */
export function leverSums(knobs: KnobSpec[]): Record<Lever, number> {
  const sums: Record<Lever, number> = { tempo: 0, loudness: 0, brightness: 0, space: 0, swing: 0, density: 0 };
  for (const knob of knobs) {
    const offset = knob.kind === "knob" ? (knob.value - 50) / 50 : knob.value ? 1 : 0;
    for (const { lever, dir } of knob.levers) sums[lever] += offset * dir;
  }
  for (const lever of LEVERS) sums[lever] = clamp1(sums[lever]);
  return sums;
}

/** Turn the current controls into mix settings the audio engine understands, without the AI. */
export function applyLevers(knobs: KnobSpec[]): MixState {
  const { tempo: t, loudness: l, brightness: b, space: s, swing: w, density: d } = leverSums(knobs);
  return {
    tempoScale: 2 ** (0.5 * t),
    gainDb: 6 * l,
    filterHz: 600 * (20000 / 600) ** ((b + 1) / 2),
    reverbWet: 0.3 + 0.2 * s, // = 0.1 + 0.2(s+1), written to stay exact at s = 0
    swing: Math.max(0, w) * 0.5,
    density: d < 0 ? 1 + 0.5 * d : 1,
  };
}

export const NEUTRAL_MIX: MixState = applyLevers([]);

/** Deterministic hash of a string into [0, 1) (FNV-1a). */
function hash01(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 2 ** 32;
}

/** Density thins only off-beat (odd 16th) hi-hats; everything else always plays. */
export function keepAtDensity(e: NoteEvent, density: number): boolean {
  if (e.instrument !== "drums" || e.midi !== DRUM_MIDI.hat) return true;
  const step = Math.round(e.startBeat * 4);
  if (step % 2 === 0) return true;
  return hash01(e.id) < density;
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
 * The event as the band plays it under this mix: null when density drops it,
 * moved later when swing applies. Audio and the stage both use this, so what
 * you see is what you hear.
 */
export function performed(e: NoteEvent, mix: MixState): NoteEvent | null {
  if (!keepAtDensity(e, mix.density)) return null;
  const offset = swingOffset(e.startBeat, mix.swing);
  return offset ? { ...e, startBeat: e.startBeat + offset } : e;
}
