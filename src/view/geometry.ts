import { DRUM_MIDI } from "@/music/expand";
import type { NoteEvent } from "@/music/types";

export const KEY_LOW = 36; // C2
export const KEY_HIGH = 96; // C7
export const LOOKAHEAD_SEC = 3.5;
/** Black keys are this fraction of a white key's width. */
const BLACK_RATIO = 0.6;
/** Drum hits are drawn at least this tall so short hits stay visible. */
const MIN_DRUM_HEIGHT = 6;
const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);

export interface KeyRect {
  x: number;
  w: number;
  black: boolean;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Lanes = Map<number, { x: number; w: number }>;

export const isBlack = (midi: number) => BLACK_PITCH_CLASSES.has(((midi % 12) + 12) % 12);

export function layoutKeyboard(width: number): Map<number, KeyRect> {
  let whiteCount = 0;
  for (let m = KEY_LOW; m <= KEY_HIGH; m++) if (!isBlack(m)) whiteCount++;
  const ww = width / whiteCount;
  const bw = ww * BLACK_RATIO;
  const keys = new Map<number, KeyRect>();
  let whiteIndex = 0;
  for (let m = KEY_LOW; m <= KEY_HIGH; m++) {
    if (isBlack(m)) {
      keys.set(m, { x: whiteIndex * ww - bw / 2, w: bw, black: true });
    } else {
      keys.set(m, { x: whiteIndex * ww, w: ww, black: false });
      whiteIndex++;
    }
  }
  return keys;
}

/** Shift by octaves into [KEY_LOW, KEY_HIGH] so every pitch has a key to land on. */
export function foldIntoRange(midi: number): number {
  let m = midi;
  while (m < KEY_LOW) m += 12;
  while (m > KEY_HIGH) m -= 12;
  return m;
}

function fallRect(
  startBeat: number,
  lengthBeats: number,
  nowBeat: number,
  beatsVisible: number,
  fallHeight: number,
  minHeight = 0,
): { y: number; h: number } | null {
  const bottom = fallHeight * (1 - (startBeat - nowBeat) / beatsVisible);
  const h = Math.max(minHeight, (fallHeight * lengthBeats) / beatsVisible);
  const y = bottom - h;
  if (bottom <= 0 || y >= fallHeight) return null;
  return { y, h };
}

/** Where a pitched note is drawn while falling; null when off-screen or a drum. */
export function noteRect(
  e: NoteEvent,
  nowBeat: number,
  beatsVisible: number,
  fallHeight: number,
  keys: Map<number, KeyRect>,
): Rect | null {
  if (e.instrument === "drums") return null;
  const key = keys.get(foldIntoRange(e.midi));
  const v = key && fallRect(e.startBeat, e.lengthBeats, nowBeat, beatsVisible, fallHeight);
  return key && v ? { x: key.x, w: key.w, ...v } : null;
}

/** Kick, snare and hat lanes side by side in the pad column. */
export function layoutPads(x: number, width: number): Lanes {
  const lanes: Lanes = new Map();
  const order = [DRUM_MIDI.kick, DRUM_MIDI.snare, DRUM_MIDI.hat];
  const w = width / order.length;
  order.forEach((midi, i) => lanes.set(midi, { x: x + i * w, w }));
  return lanes;
}

export function drumRect(e: NoteEvent, nowBeat: number, beatsVisible: number, fallHeight: number, pads: Lanes): Rect | null {
  if (e.instrument !== "drums") return null;
  const lane = pads.get(e.midi);
  const v = lane && fallRect(e.startBeat, e.lengthBeats, nowBeat, beatsVisible, fallHeight, MIN_DRUM_HEIGHT);
  return lane && v ? { x: lane.x, w: lane.w, ...v } : null;
}
