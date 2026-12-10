"use client";

import { useEffect, useRef } from "react";
import { performed } from "@/levers/levers";
import { DRUM_MIDI } from "@/music/expand";
import { BEATS_PER_BAR } from "@/music/pitch";
import { FADE_MS, type Timeline } from "@/music/timeline";
import type { Instrument, MixState, NoteEvent } from "@/music/types";
import { readPalette, type StagePalette } from "./colors";
import {
  drumRect,
  foldIntoRange,
  layoutKeyboard,
  layoutPads,
  LOOKAHEAD_SEC,
  noteRect,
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
) {
  const beatsVisible = (LOOKAHEAD_SEC * bpm) / 60;
  const secPerBeat = 60 / bpm;
  const { width, height, fallHeight, keys, pads } = L;

  // Stage background
  const bg = ctx.createLinearGradient(0, 0, 0, fallHeight);
  bg.addColorStop(0, palette.bg2);
  bg.addColorStop(1, palette.bg);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Octave guides (every C) and bar lines
  ctx.fillStyle = palette.grid;
  for (const [midi, k] of keys) if (midi % 12 === 0) ctx.fillRect(Math.round(k.x), 0, 1, fallHeight);
  const firstBar = Math.ceil(now / BEATS_PER_BAR) * BEATS_PER_BAR;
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

  const drawEvent = (e: NoteEvent, alpha: number) => {
    const rect = e.instrument === "drums" ? drumRect(e, now, beatsVisible, fallHeight, pads) : noteRect(e, now, beatsVisible, fallHeight, keys);
    if (!rect) return;
    const color = palette.instruments[e.instrument];
    const inset = e.instrument === "drums" ? 6 : 1.5;
    const r = { x: rect.x + inset, y: rect.y, w: Math.max(2, rect.w - inset * 2), h: Math.max(2, rect.h - 1) };
    const clipped = { ...r, h: Math.min(r.h, fallHeight - r.y) };
    if (clipped.h <= 0) return;
    ctx.globalAlpha = alpha * (e.filler ? 0.35 : 0.55 + 0.45 * e.velocity);
    ctx.fillStyle = color;
    if (isSounding(e, now)) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
    }
    roundRect(ctx, clipped, 4);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(clipped.x + 2, clipped.y + 1, Math.max(0, clipped.w - 4), 1.5);
  };

  // Notes fading out after a rewrite
  const wall = performance.now();
  timeline.pruneFading(wall);
  for (const f of timeline.fading) drawEvent(f.event, Math.max(0, 1 - (wall - f.since) / FADE_MS));

  for (const e of events) {
    drawEvent(e, 1);
    if (isSounding(e, now) || (e.instrument === "drums" && now >= e.startBeat && now < e.startBeat + 0.5)) {
      if (e.instrument === "drums") litPads.set(e.midi, Math.max(litPads.get(e.midi) ?? 0, e.velocity));
      else lit.set(foldIntoRange(e.midi), e.instrument);
    }
  }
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

  // Hit line
  const line = ctx.createLinearGradient(0, 0, width, 0);
  line.addColorStop(0, "rgba(224,165,74,0)");
  line.addColorStop(0.5, "rgba(224,165,74,0.55)");
  line.addColorStop(1, "rgba(224,165,74,0)");
  ctx.fillStyle = line;
  ctx.fillRect(0, fallHeight - 1, width, 2);

  // Keyboard
  const kbTop = fallHeight + 2;
  const kbH = L.keyboardHeight - 2;
  for (const [midi, k] of keys) {
    if (k.black) continue;
    const instrument = lit.get(midi);
    ctx.fillStyle = instrument ? palette.instruments[instrument] : palette.keyWhite;
    roundRect(ctx, { x: k.x + 0.5, y: kbTop, w: k.w - 1, h: kbH }, 3);
    ctx.fill();
  }
  for (const [midi, k] of keys) {
    if (!k.black) continue;
    const instrument = lit.get(midi);
    ctx.fillStyle = instrument ? palette.instruments[instrument] : palette.keyBlack;
    roundRect(ctx, { x: k.x, y: kbTop, w: k.w, h: kbH * 0.62 }, 2);
    ctx.fill();
  }

  // Drum pads
  for (const [midi, lane] of pads) {
    const level = litPads.get(midi) ?? 0;
    const pad = { x: lane.x + 4, y: kbTop, w: lane.w - 8, h: kbH };
    ctx.fillStyle = palette.bg2;
    roundRect(ctx, pad, 8);
    ctx.fill();
    if (level > 0) {
      ctx.globalAlpha = 0.35 + 0.65 * level;
      ctx.fillStyle = palette.instruments.drums;
      ctx.shadowColor = palette.instruments.drums;
      ctx.shadowBlur = 18;
      roundRect(ctx, pad, 8);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = "rgba(255,111,125,0.45)";
    ctx.lineWidth = 1;
    roundRect(ctx, pad, 8);
    ctx.stroke();
    ctx.fillStyle = level > 0 ? palette.bg : palette.ink;
    ctx.globalAlpha = 0.8;
    ctx.font = `500 ${Math.max(9, Math.min(12, lane.w / 5))}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(PAD_LABELS[midi] ?? "", pad.x + pad.w / 2, pad.y + pad.h / 2);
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
      drawFrame(ctx, layout, timeline, clock.current.getNowBeat(), bpm, clock.current.getMix(), palette);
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
