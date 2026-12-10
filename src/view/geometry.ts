import { DRUM_MIDI } from "@/music/expand";
import type { Instrument, NoteEvent } from "@/music/types";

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

export interface Point {
  x: number;
  y: number;
}

/**
 * Where each instrument stands in the room. The sizes are the ones in
 * room.module.css; `atX` and `atY` pick the spot the notes leave from, as a
 * fraction of the instrument's own width (from its centre) and height (from its foot).
 */
interface Spot {
  left: number;
  foot: number;
  maxOfHeight: number;
  maxOfWidth: number;
  aspect: number;
  atX: number;
  atY: number;
}

const BASS: Spot = { left: 0.095, foot: 0.03, maxOfHeight: 0.8, maxOfWidth: 0.28, aspect: 330 / 500, atX: 0.18, atY: 0.27 };
const GUITAR: Spot = { left: 0.28, foot: 0.03, maxOfHeight: 0.76, maxOfWidth: 0.26, aspect: 220 / 470, atX: 0.04, atY: 0.3 };
const PIANO: Spot = { left: 0.515, foot: 0.05, maxOfHeight: 0.68, maxOfWidth: 0.23, aspect: 480 / 410, atX: 0, atY: 0.43 };
const DRUMS: Spot = { left: 0.845, foot: 0.03, maxOfHeight: 0.72, maxOfWidth: 0.24, aspect: 540 / 430, atX: 0, atY: 0.27 };
const SNARE: Spot = { ...DRUMS, atX: -0.26, atY: 0.39 };
const HAT: Spot = { ...DRUMS, atX: -0.36, atY: 0.59 };

function spotOf(instrument: Instrument, midi: number): Spot {
  if (instrument === "bass") return BASS;
  if (instrument === "guitar") return GUITAR;
  if (instrument === "piano") return PIANO;
  if (midi === DRUM_MIDI.snare) return SNARE;
  return midi === DRUM_MIDI.hat ? HAT : DRUMS;
}

/** The spot on the instrument its notes fly out of, in a room of this size. */
export function throwPoint(instrument: Instrument, midi: number, roomWidth: number, roomHeight: number): Point {
  const s = spotOf(instrument, midi);
  const height = Math.min(s.maxOfHeight * roomHeight, s.maxOfWidth * roomWidth);
  return {
    x: s.left * roomWidth + s.atX * height * s.aspect,
    y: roomHeight * (1 - s.foot) - s.atY * height,
  };
}

/** How far above the higher end of a throw its curve is pulled. */
const ARC_LIFT = 150;
/** ...but no higher than this, or the curve would leave the top of the glass. */
const ARC_CEILING = -20;

/** A thrown note's position, `t` (0..1) of the way along its arc. */
export function arcPoint(from: Point, to: Point, t: number): Point {
  const pull = { x: (from.x + to.x) / 2, y: Math.max(ARC_CEILING, Math.min(from.y, to.y) - ARC_LIFT) };
  const u = 1 - t;
  return {
    x: u * u * from.x + 2 * u * t * pull.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * pull.y + t * t * to.y,
  };
}
