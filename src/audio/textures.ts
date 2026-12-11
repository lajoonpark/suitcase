import type { BaseContext, Gain, ToneAudioNode } from "tone";
import type { Texture } from "@/music/types";
import type { ToneModule } from "./samples";

/** Ambient layers beside the band: silent and unbuilt until a control asks for them. */
export interface Textures {
  set(levels: Record<Texture, number>, rampSec: number): void;
  stop(): void;
}

const SAMPLE_RATE = 44100;
const RAIN_SEC = 5;
const CRACKLE_SEC = 4;
/** About -20 dB at full rain, clearly under the melody. */
const RAIN_MAX_GAIN = 0.1;
/** Roof rumble relative to the window rain. */
const ROOF_GAIN = 0.35;
/** Vinyl surface hiss and clicks, clearly audible without crowding the band. */
const CRACKLE_MAX_GAIN = 0.14;
const SEAM_SAMPLES = Math.round(SAMPLE_RATE * 0.05);

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Blend the last 50 ms into the first so looped noise never ticks at the seam. */
function crossfadeLoop(channels: Float32Array[]): Float32Array[] {
  for (const ch of channels) {
    const n = ch.length;
    for (let i = 0; i < SEAM_SAMPLES; i++) {
      const t = i / SEAM_SAMPLES;
      ch[i] = ch[i] * t + ch[n - SEAM_SAMPLES + i] * (1 - t);
    }
  }
  return channels;
}

let pinkNoise: Float32Array[] | null = null;
let brownNoise: Float32Array[] | null = null;
let crackleNoise: Float32Array[] | null = null;

function makePink(): Float32Array[] {
  if (pinkNoise) return pinkNoise;
  const rand = seeded(0x5241494e);
  const len = SAMPLE_RATE * RAIN_SEC;
  pinkNoise = crossfadeLoop(
    Array.from({ length: 2 }, () => {
      const out = new Float32Array(len);
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = rand() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
      return out;
    }),
  );
  return pinkNoise;
}

function makeBrown(): Float32Array[] {
  if (brownNoise) return brownNoise;
  const rand = seeded(0x524f4f46);
  const len = SAMPLE_RATE * RAIN_SEC;
  brownNoise = crossfadeLoop(
    Array.from({ length: 2 }, () => {
      const out = new Float32Array(len);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = rand() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        out[i] = last * 3.5;
      }
      return out;
    }),
  );
  return brownNoise;
}

/** Four seconds of faint vinyl hiss and ~12 clicks a second at mixed levels, from a fixed seed. */
function makeCrackle(): Float32Array[] {
  if (crackleNoise) return crackleNoise;
  const rand = seeded(0x56494e59);
  const len = SAMPLE_RATE * CRACKLE_SEC;
  const channels = [new Float32Array(len), new Float32Array(len)];
  // Faint surface hiss
  for (let c = 0; c < 2; c++) {
    let prev = 0;
    for (let i = 0; i < len; i++) {
      const w = rand() * 2 - 1;
      // Gentle high-emphasis hiss
      const h = (w - 0.5 * prev) * 0.014;
      prev = w;
      channels[c][i] = h;
    }
  }
  // ~48 clicks over 4 s (~12/s) at mixed levels and stereo positions
  const clicks = 48;
  for (let n = 0; n < clicks; n++) {
    const start = Math.floor(rand() * (len - 120));
    const amp = (0.12 + rand() ** 2 * 0.65) * (rand() < 0.5 ? 1 : -1);
    const pan = 0.25 + rand() * 0.5;
    const decay = 8 + rand() * 34; // ~0.2..1 ms impulse tail
    const left = Math.cos(pan * Math.PI * 0.5);
    const right = Math.sin(pan * Math.PI * 0.5);
    for (let j = 0; j < 96 && start + j < len; j++) {
      const sample = amp * Math.exp(-j / decay) * (j === 0 ? 1 : 0.6 - rand() * 0.5);
      channels[0][start + j] += sample * left;
      channels[1][start + j] += sample * right;
    }
  }
  crackleNoise = crossfadeLoop(channels);
  return crackleNoise;
}

function loopBuffer(tone: ToneModule, context: BaseContext, data: Float32Array[]) {
  const raw = context.createBuffer(data.length, data[0].length, SAMPLE_RATE);
  data.forEach((ch, c) => raw.getChannelData(c).set(ch));
  return new tone.ToneBufferSource({ context, url: new tone.ToneAudioBuffer(raw), loop: true });
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const levelGain = (level: number, max: number) => max * clamp01(level) ** 1.5;

function setGain(node: Gain, target: number, rampSec: number) {
  if (rampSec <= 0) node.gain.value = target;
  else node.gain.rampTo(target, rampSec);
}

/** Synthesised rain and vinyl crackle, plugged straight into `output` (the rack's bus, after filter and reverb). */
export function createTextures(tone: ToneModule, context: BaseContext, output: ToneAudioNode): Textures {
  let rainGain: Gain | null = null;
  let crackleGain: Gain | null = null;

  const startRain = () => {
    const gain = new tone.Gain({ context, gain: 0 }).connect(output);
    const hp = new tone.Filter({ context, type: "highpass", frequency: 400 });
    const lp = new tone.Filter({ context, type: "lowpass", frequency: 7000 });
    loopBuffer(tone, context, makePink()).chain(hp, lp, gain).start(0);

    const roofLp = new tone.Filter({ context, type: "lowpass", frequency: 300 });
    const roofGain = new tone.Gain({ context, gain: ROOF_GAIN });
    loopBuffer(tone, context, makeBrown()).chain(roofLp, roofGain, gain).start(0);
    rainGain = gain;
  };

  const startCrackle = () => {
    const gain = new tone.Gain({ context, gain: 0 }).connect(output);
    const hp = new tone.Filter({ context, type: "highpass", frequency: 700 });
    loopBuffer(tone, context, makeCrackle()).chain(hp, gain).start(0);
    crackleGain = gain;
  };

  return {
    set(levels, rampSec) {
      if (levels.rain > 0 && !rainGain) startRain();
      if (rainGain) setGain(rainGain, levelGain(levels.rain, RAIN_MAX_GAIN), rampSec);
      if (levels.crackle > 0 && !crackleGain) startCrackle();
      if (crackleGain) setGain(crackleGain, levelGain(levels.crackle, CRACKLE_MAX_GAIN), rampSec);
    },
    stop() {
      if (rainGain) setGain(rainGain, 0, 0.08);
      if (crackleGain) setGain(crackleGain, 0, 0.08);
    },
  };
}
