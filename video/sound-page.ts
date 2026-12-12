// Runs in the browser: plays the film's log on the app's own instruments, into a file.
import * as Tone from "tone";
import { createRack, createVoice, type Voice } from "@/audio/voices";
import { loadSamples, needsSamples } from "@/audio/samples";
import { createTextures } from "@/audio/textures";
import { playEffect, type Effect } from "@/audio/effects";
import { chairOf, type Sound } from "@/band/sounds";
import { touch } from "@/music/feel";
import type { MixState, NoteEvent } from "@/music/types";

interface Log {
  length: number;
  notes: { t: number; dur: number; sound: Sound; e: NoteEvent }[];
  mixes: { t: number; mix: MixState }[];
  /** The studio's own sounds: the cat, the thunder. */
  effects: { t: number; effect: Effect }[];
  /** When a storm came inside, and when it cleared. */
  storms: { t: number; on: boolean }[];
}

/** How hard it rains in a storm, as in the app's engine (src/audio/engine.ts). */
const STORM_RAIN = 1;
/** Small sounds that aren't music: keys, clicks, tape, feet of instruments on the floor. */
type Cue = { t: number; kind: "key" | "click" | "tape" | "thump" | "stick" | "notch"; level?: number };

const RATE = 48000;

function foley(ctx: OfflineAudioContext, cue: Cue, n: number) {
  const out = ctx.createGain();
  out.gain.value = cue.level ?? 1;
  out.connect(ctx.destination);
  const t = Math.max(0, cue.t);
  const wobble = 0.85 + 0.3 * (((Math.sin(n * 91.7) * 4375.8) % 1) + 1) % 1;
  const noise = (sec: number, type: BiquadFilterType, hz: number, q: number, gain: number, at = t, attack = 0.001) => {
    const buffer = ctx.createBuffer(1, Math.ceil(sec * RATE), RATE);
    const d = buffer.getChannelData(0);
    let seed = 1234 + n * 77;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 16807) % 2147483647;
      d[i] = (seed / 1073741823.5 - 1) * Math.min(1, i / (attack * RATE)) * Math.exp((-5 * i) / d.length);
    }
    const src = new AudioBufferSourceNode(ctx, { buffer });
    const f = new BiquadFilterNode(ctx, { type, frequency: hz, Q: q });
    const g = new GainNode(ctx, { gain });
    src.connect(f).connect(g).connect(out);
    src.start(at);
  };
  const tone = (hz: number, to: number, sec: number, gain: number, type: OscillatorType = "sine") => {
    const o = new OscillatorNode(ctx, { type, frequency: hz });
    const g = new GainNode(ctx, { gain: 0 });
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(to, t + sec);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + sec + 0.02);
  };
  if (cue.kind === "key") {
    noise(0.035, "bandpass", 2300 * wobble, 1.1, 0.16);
    tone(190 * wobble, 120, 0.045, 0.07);
  } else if (cue.kind === "click") {
    noise(0.02, "bandpass", 3200, 1.5, 0.3);
    noise(0.02, "bandpass", 2200, 1.5, 0.2, t + 0.07);
    tone(240, 140, 0.05, 0.1);
  } else if (cue.kind === "tape") {
    // Pulled off the roll, then pressed down.
    noise(0.13, "bandpass", 3600 * wobble, 0.8, 0.14, Math.max(0, t - 0.05), 0.05);
    tone(150, 80, 0.08, 0.16);
  } else if (cue.kind === "thump") {
    tone(125 * wobble, 52, 0.17, 0.42);
    noise(0.05, "lowpass", 900, 0.7, 0.25);
  } else if (cue.kind === "stick") {
    tone(1650, 1500, 0.06, 0.12, "triangle");
    noise(0.03, "bandpass", 2600, 3, 0.4);
  } else noise(0.012, "bandpass", 1900, 2, 0.16);
}

async function render(log: Log, cues: Cue[]): Promise<string> {
  const context = new Tone.OfflineContext(2, log.length, RATE);
  const first = log.mixes[0].mix;
  const rack = createRack(Tone, context, first);
  const textures = createTextures(Tone, context, rack.bus);
  await rack.ready;
  const voices = new Map<Sound, Voice>();
  for (const sound of new Set(log.notes.map((n) => n.sound))) {
    const samples = needsSamples(sound) ? await loadSamples(Tone, sound) : null;
    voices.set(sound, createVoice(Tone, context, sound, samples, rack.inputs[chairOf(sound)]));
  }
  // Like the app's engine: notes a moment ahead, the desk as it is moved.
  const at = (t: number, fn: () => void) => void context.setTimeout(fn, Math.max(0, t));
  for (const { t, dur, sound, e } of log.notes) {
    const { velocity, lateSec } = touch(e);
    if (t < 0) continue;
    at(t - 0.1, () => voices.get(sound)!.play(e.midi, t + lateSec, dur, velocity));
  }
  // The rain, as the engine has it: a storm pours whatever the desk says, and comes in over two seconds.
  let mix = log.mixes[0].mix;
  let storm = false;
  const weather = () => textures.set({ rain: storm ? Math.max(mix.rain, STORM_RAIN) : mix.rain, crackle: mix.crackle }, storm ? 2 : 0.6);
  for (const m of log.mixes) {
    at(m.t, () => {
      mix = m.mix;
      rack.setMix(mix, 0.15);
      weather();
    });
  }
  for (const s of log.storms ?? []) at(s.t, () => ((storm = s.on), weather()));
  const music = (await context.render(true)).get()!;
  return wav(await withCues(music, cues, log.effects ?? []));
}

async function withCues(music: AudioBuffer, cues: Cue[], effects: Log["effects"]): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, music.length, RATE);
  const src = new AudioBufferSourceNode(ctx, { buffer: music });
  src.connect(ctx.destination);
  src.start(0);
  cues.forEach((c, n) => foley(ctx, c, n));
  // Before rendering the context's clock is at 0, so the delay is the time in the film.
  for (const { t, effect } of effects) if (t >= 0) playEffect(ctx, effect, t);
  return ctx.startRendering();
}

/** 32-bit float WAV, as base64. */
function wav(b: AudioBuffer): string {
  const [l, r] = [b.getChannelData(0), b.getChannelData(1)];
  const bytes = new DataView(new ArrayBuffer(44 + b.length * 8));
  const text = (o: number, s: string) => [...s].forEach((c, i) => bytes.setUint8(o + i, c.charCodeAt(0)));
  text(0, "RIFF"); bytes.setUint32(4, 36 + b.length * 8, true); text(8, "WAVEfmt ");
  bytes.setUint32(16, 16, true); bytes.setUint16(20, 3, true); bytes.setUint16(22, 2, true);
  bytes.setUint32(24, RATE, true); bytes.setUint32(28, RATE * 8, true); bytes.setUint16(32, 8, true); bytes.setUint16(34, 32, true);
  text(36, "data"); bytes.setUint32(40, b.length * 8, true);
  for (let i = 0; i < b.length; i++) {
    bytes.setFloat32(44 + i * 8, l[i], true);
    bytes.setFloat32(48 + i * 8, r[i], true);
  }
  const u8 = new Uint8Array(bytes.buffer);
  let s = "";
  for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768));
  return btoa(s);
}

(window as unknown as { renderFilm: typeof render }).renderFilm = render;
