"use client";

import { useEffect, useRef } from "react";
import { performed } from "@/levers/levers";
import { DRUM_MIDI } from "@/music/expand";
import { BEATS_PER_BAR } from "@/music/pitch";
import { FADE_MS, type Timeline } from "@/music/timeline";
import type { Instrument, MixState, NoteEvent } from "@/music/types";
import { readPalette, type StagePalette } from "./colors";
import { Flights } from "./flights";
import {
  arcPoint,
  drumRect,
  foldIntoRange,
  layoutKeyboard,
  layoutPads,
  LOOKAHEAD_SEC,
  noteRect,
  throwPoint,
  type KeyRect,
  type Lanes,
  type Rect,
} from "./geometry";

interface StageProps {
  timeline: Timeline;
  getNowBeat: () => number;
  getBpm: () => number;
  /** The current mix, so the stage draws exactly what the band plays (swing, density). */
  getMix: () => MixState;
}

/** How far back to look for notes that started earlier but are still sounding. */
const MAX_NOTE_BEATS = 16;
/** Hit glow lasts this many seconds after a note lands. */
const SPARK_SEC = 0.35;
/** The part of a throw spent in the air; the rest is the note stretching out to its full length. */
const AIR = 0.78;
/** Height of a note while it is in the air. */
const CHIP_HEIGHT = 20;
const PAD_LABELS: Record<number, string> = { [DRUM_MIDI.kick]: "Kick", [DRUM_MIDI.snare]: "Snare", [DRUM_MIDI.hat]: "Hat" };

interface Layout {
  width: number;
  height: number;
  fallHeight: number;
  keyboardHeight: number;
  keys: Map<number, KeyRect>;
  pads: Lanes;
}

function computeLayout(width: number, height: number): Layout {
  const keyboardHeight = Math.round(Math.min(140, Math.max(56, height * 0.17)));
  const padsWidth = Math.round(Math.max(72, width * 0.15));
  const gap = 10;
  return {
    width,
    height,
    keyboardHeight,
    fallHeight: height - keyboardHeight,
    keys: layoutKeyboard(width - padsWidth - gap),
    pads: layoutPads(width - padsWidth, padsWidth),
  };
}

function roundRect(ctx: CanvasRenderingContext2D, r: Rect, radius: number) {
  const rad = Math.min(radius, r.w / 2, r.h / 2);
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, rad);
}

function isSounding(e: NoteEvent, now: number): boolean {
  return now >= e.startBeat && now < e.startBeat + e.lengthBeats;
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  timeline: Timeline,
  now: number,
  bpm: number,
  mix: MixState,
  palette: StagePalette,
  flights: Flights,
  stillness: boolean,
) {
  const beatsVisible = (LOOKAHEAD_SEC * bpm) / 60;
  const secPerBeat = 60 / bpm;
  const { width, height, fallHeight, keys, pads } = L;

  // See-through: the room shows behind the notes.
  ctx.clearRect(0, 0, width, height);

  // Octave guides (every C) and bar lines
  ctx.fillStyle = palette.grid;
  for (const [midi, k] of keys) if (midi % 12 === 0) ctx.fillRect(Math.round(k.x), 0, 1, fallHeight);
  ctx.fillStyle = palette.bar;
  const firstBar = Math.max(0, Math.ceil(now / BEATS_PER_BAR) * BEATS_PER_BAR);
  for (let b = firstBar; b < now + beatsVisible; b += BEATS_PER_BAR) {
    const y = Math.round(fallHeight * (1 - (b - now) / beatsVisible));
    ctx.fillRect(0, y, width, 1);
  }

  const events = timeline
    .window(now - MAX_NOTE_BEATS, now + beatsVisible)
    .map((e) => performed(e, mix))
    .filter((e): e is NoteEvent => e !== null);
  const lit = new Map<number, Instrument>();
  const litPads = new Map<number, number>();

  const placeOf = (e: NoteEvent): Rect | null => {
    const rect = e.instrument === "drums" ? drumRect(e, now, beatsVisible, fallHeight, pads) : noteRect(e, now, beatsVisible, fallHeight, keys);
    if (!rect) return null;
    const inset = e.instrument === "drums" ? Math.min(6, rect.w * 0.12) : 1.5;
    return { x: rect.x + inset, y: rect.y, w: Math.max(2, rect.w - inset * 2), h: Math.max(2, rect.h - 1) };
  };

  /** Draws a note in its place. `grown` is how much of its length shows yet, from its landing end up. */
  const drawEvent = (e: NoteEvent, alpha: number, grown = 1) => {
    const place = placeOf(e);
    if (!place) return;
    const color = palette.instruments[e.instrument];
    const h = Math.min(place.h, CHIP_HEIGHT) + Math.max(0, place.h - CHIP_HEIGHT) * grown;
    const r = { ...place, y: place.y + place.h - h, h };
    const clipped = { ...r, h: Math.min(r.h, fallHeight - r.y) };
    if (clipped.h <= 0) return;
    // Printed like the room: flat colour inside an ink outline, brighter while it sounds.
    const body = alpha * (e.filler ? 0.4 : 0.8 + 0.2 * e.velocity);
    ctx.globalAlpha = body;
    ctx.fillStyle = color;
    if (isSounding(e, now)) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 16;
    }
    roundRect(ctx, clipped, 5);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    if (clipped.h > 12) {
      ctx.globalAlpha = body * 0.5;
      ctx.fillStyle = palette.paper;
      ctx.fillRect(clipped.x + clipped.w * 0.22, clipped.y + 5, Math.max(1.5, clipped.w * 0.14), clipped.h - 10);
    }
  };

  /** Draws a note on its way from the instrument that plays it to its place on the glass. */
  const drawThrown = (e: NoteEvent, t: number) => {
    const place = placeOf(e);
    if (!place) return;
    const h = Math.min(place.h, CHIP_HEIGHT);
    const from = throwPoint(e.instrument, e.midi, width, fallHeight);
    const to = { x: place.x + place.w / 2, y: place.y + place.h - h / 2 };
    const at = (u: number) => arcPoint(from, to, 1 - (1 - u) ** 1.6);
    ctx.fillStyle = palette.instruments[e.instrument];
    for (let i = 4; i >= 1; i--) {
      const back = at(Math.max(0, t - i * 0.05));
      ctx.globalAlpha = 0.34 - i * 0.065;
      ctx.beginPath();
      ctx.arc(back.x, back.y, Math.max(2, 7.5 - i * 1.2), 0, Math.PI * 2);
      ctx.fill();
    }
    const p = at(t);
    const size = 0.55 + 0.45 * Math.min(1, t * 2.5);
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 8);
    ctx.translate(p.x, p.y);
    ctx.rotate((to.x >= from.x ? -1 : 1) * (1 - t) ** 1.5 * 2.4);
    ctx.scale(size, size);
    roundRect(ctx, { x: -place.w / 2, y: -h / 2, w: place.w, h }, 5);
    ctx.fill();
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  };

  // Notes fading out after a rewrite
  const wall = performance.now();
  timeline.pruneFading(wall);
  for (const f of timeline.fading) drawEvent(f.event, Math.max(0, 1 - (wall - f.since) / FADE_MS));

  flights.update(events, now, beatsVisible, secPerBeat, wall);
  const inTheAir: [NoteEvent, number][] = [];
  for (const e of events) {
    const progress = flights.progress(e.id, wall);
    if (stillness) drawEvent(e, progress);
    else if (progress >= AIR) drawEvent(e, 1, 1 - (1 - (progress - AIR) / (1 - AIR)) ** 2);
    else if (progress > 0) inTheAir.push([e, progress / AIR]);
    if (isSounding(e, now) || (e.instrument === "drums" && now >= e.startBeat && now < e.startBeat + 0.5)) {
      if (e.instrument === "drums") litPads.set(e.midi, Math.max(litPads.get(e.midi) ?? 0, e.velocity));
      else lit.set(foldIntoRange(e.midi), e.instrument);
    }
  }
  for (const [e, t] of inTheAir) drawThrown(e, t);
  ctx.globalAlpha = 1;

  // Hit sparks where notes land
  for (const e of events) {
    const ageSec = (now - e.startBeat) * secPerBeat;
    if (ageSec < 0 || ageSec > SPARK_SEC || e.filler) continue;
    const lane = e.instrument === "drums" ? pads.get(e.midi) : keys.get(foldIntoRange(e.midi));
    if (!lane) continue;
    const t = 1 - ageSec / SPARK_SEC;
    const cx = lane.x + lane.w / 2;
    const radius = 10 + lane.w * 1.2 * (1 - t) + 8;
    const g = ctx.createRadialGradient(cx, fallHeight, 0, cx, fallHeight, radius);
    g.addColorStop(0, palette.instruments[e.instrument]);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = t * 0.8 * (0.5 + 0.5 * e.velocity);
    ctx.fillStyle = g;
    ctx.fillRect(cx - radius, fallHeight - radius, radius * 2, radius * 2);
  }
  ctx.globalAlpha = 1;

  // The ledge the notes land on
  ctx.fillStyle = palette.ink;
  ctx.fillRect(0, fallHeight - 2, width, L.keyboardHeight + 2);

  // Keyboard
  const kbTop = fallHeight + 2;
  const kbH = L.keyboardHeight - 5;
  for (const [midi, k] of keys) {
    if (k.black) continue;
    const instrument = lit.get(midi);
    ctx.fillStyle = instrument ? palette.instruments[instrument] : palette.keyWhite;
    roundRect(ctx, { x: k.x + 1, y: kbTop, w: k.w - 2, h: kbH }, 4);
    ctx.fill();
  }
  for (const [midi, k] of keys) {
    if (!k.black) continue;
    const instrument = lit.get(midi);
    ctx.fillStyle = instrument ? palette.instruments[instrument] : palette.keyBlack;
    roundRect(ctx, { x: k.x, y: kbTop, w: k.w, h: kbH * 0.62 }, 2);
    ctx.fill();
  }

  // Drum pads. On a phone they are too narrow for their names, which then all turn on their side.
  const narrowest = Math.min(...[...pads.values()].map((lane) => lane.w));
  ctx.font = `${Math.max(14, Math.min(20, narrowest / 3.2))}px ${palette.labelFont}`;
  const sideways = Object.values(PAD_LABELS).some((label) => ctx.measureText(label).width > narrowest * 0.84 - 6);
  for (const [midi, lane] of pads) {
    const level = litPads.get(midi) ?? 0;
    const margin = Math.min(4, lane.w * 0.08);
    const pad = { x: lane.x + margin, y: kbTop, w: lane.w - margin * 2, h: kbH };
    ctx.fillStyle = palette.pad;
    roundRect(ctx, pad, 10);
    ctx.fill();
    if (level > 0) {
      ctx.globalAlpha = 0.4 + 0.6 * level;
      ctx.fillStyle = palette.instruments.drums;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = palette.instruments.drums;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = level > 0 ? palette.ink : palette.paper;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.save();
    ctx.translate(pad.x + pad.w / 2, pad.y + pad.h / 2);
    if (sideways) ctx.rotate(-Math.PI / 2);
    ctx.fillText(PAD_LABELS[midi] ?? "", 0, 0);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

/** The falling-notes view: one canvas redrawn every frame from the shared timeline. */
export function Stage({ timeline, getNowBeat, getBpm, getMix }: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clock = useRef({ getNowBeat, getBpm, getMix });
  useEffect(() => {
    clock.current = { getNowBeat, getBpm, getMix };
  }, [getNowBeat, getBpm, getMix]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const palette = readPalette(canvas);
    const flights = new Flights();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let layout = computeLayout(1, 1);

    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layout = computeLayout(Math.max(1, width), Math.max(1, height));
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    let raf = 0;
    const frame = () => {
      const bpm = clock.current.getBpm() || 90;
      drawFrame(ctx, layout, timeline, clock.current.getNowBeat(), bpm, clock.current.getMix(), palette, flights, reducedMotion.matches);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [timeline]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Falling notes: melody, chords, bass and drums landing on a keyboard and drum pads"
      style={{ display: "block", width: "100%", height: "100%" }}
    />
  );
}
