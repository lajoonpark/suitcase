/**
 * Little sounds from the studio itself, not from the band: the cat, the weather,
 * the fuse box. Made on the spot with plain Web Audio, straight to the speakers,
 * so the desk's faders don't change them and they never end up on a tape.
 */
export type Effect = "hiss" | "meow" | "thunder" | "fuse" | "twinkle" | "chirp";

/** Overall level, so none of them is louder than the band. */
const LEVEL = 0.5;

function noise(ctx: BaseAudioContext, seconds: number, brown = false): AudioBufferSourceNode {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else data[i] = white;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  return source;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, Q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = Q;
  return f;
}

/** A gain that rises to `peak` in `attack` seconds and dies away over `decay`. */
function envelope(ctx: BaseAudioContext, at: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak * LEVEL, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  return g;
}

function chain(...nodes: AudioNode[]): void {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
}

/** Through the teeth: bright noise that swells, holds, and runs out of breath. */
function hiss(ctx: BaseAudioContext, out: AudioNode, at: number) {
  const src = noise(ctx, 1.3);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.5 * LEVEL, at + 0.06);
  g.gain.setValueAtTime(0.42 * LEVEL, at + 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 1.25);
  chain(src, filter(ctx, "highpass", 2600), filter(ctx, "peaking", 6200, 1.2), g, out);
  src.start(at);
  src.stop(at + 1.3);
}

/** A buzzy voice that slides up and back down through an "ee" to an "ow". */
function meow(ctx: BaseAudioContext, out: AudioNode, at: number) {
  const voice = ctx.createOscillator();
  voice.type = "sawtooth";
  voice.frequency.setValueAtTime(520, at);
  voice.frequency.exponentialRampToValueAtTime(820, at + 0.18);
  voice.frequency.exponentialRampToValueAtTime(560, at + 0.62);
  const g = envelope(ctx, at, 0.35, 0.05, 0.65);
  const mouth = filter(ctx, "bandpass", 2200, 3);
  mouth.frequency.setValueAtTime(2400, at);
  mouth.frequency.exponentialRampToValueAtTime(900, at + 0.6);
  const throat = filter(ctx, "lowpass", 3200);
  chain(voice, throat, mouth, g, out);
  voice.start(at);
  voice.stop(at + 0.75);
}

/** A crack overhead, then the rumble rolling away. */
function thunder(ctx: BaseAudioContext, out: AudioNode, at: number) {
  const crack = noise(ctx, 0.5);
  chain(crack, filter(ctx, "highpass", 900), envelope(ctx, at, 0.5, 0.005, 0.4), out);
  crack.start(at);
  const rumble = noise(ctx, 4.5, true);
  const low = filter(ctx, "lowpass", 260);
  low.frequency.setValueAtTime(420, at);
  low.frequency.exponentialRampToValueAtTime(90, at + 4);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(1.4 * LEVEL, at + 0.12);
  g.gain.exponentialRampToValueAtTime(0.7 * LEVEL, at + 0.9);
  g.gain.exponentialRampToValueAtTime(0.9 * LEVEL, at + 1.4);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 4.4);
  chain(rumble, low, g, out);
  rumble.start(at);
}

/** Pop, fizz, and the hum of the room dropping away. */
function fuse(ctx: BaseAudioContext, out: AudioNode, at: number) {
  const pop = noise(ctx, 0.2);
  chain(pop, filter(ctx, "bandpass", 1800, 0.8), envelope(ctx, at, 0.6, 0.002, 0.12), out);
  pop.start(at);
  const fizz = noise(ctx, 0.7);
  chain(fizz, filter(ctx, "highpass", 4000), envelope(ctx, at + 0.05, 0.12, 0.02, 0.6), out);
  fizz.start(at + 0.05);
  const hum = ctx.createOscillator();
  hum.type = "sawtooth";
  hum.frequency.setValueAtTime(120, at);
  hum.frequency.exponentialRampToValueAtTime(30, at + 0.9);
  chain(hum, filter(ctx, "lowpass", 400), envelope(ctx, at, 0.12, 0.01, 0.9), out);
  hum.start(at);
  hum.stop(at + 1);
}

/** Three high glassy notes going up, for a star going by. */
function twinkle(ctx: BaseAudioContext, out: AudioNode, at: number) {
  [1568, 2093, 2637].forEach((hz, i) => {
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = hz;
    chain(o, envelope(ctx, at + i * 0.09, 0.12, 0.01, 0.7), out);
    o.start(at + i * 0.09);
    o.stop(at + i * 0.09 + 0.8);
  });
}

/** Two quick tweets from a bird going past the window. */
function chirp(ctx: BaseAudioContext, out: AudioNode, at: number) {
  [0, 0.16].forEach((dt) => {
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(3200, at + dt);
    o.frequency.exponentialRampToValueAtTime(4600, at + dt + 0.07);
    chain(o, envelope(ctx, at + dt, 0.12, 0.01, 0.09), out);
    o.start(at + dt);
    o.stop(at + dt + 0.12);
  });
}

const EFFECTS: Record<Effect, (ctx: BaseAudioContext, out: AudioNode, at: number) => void> = { hiss, meow, thunder, fuse, twinkle, chirp };

/** Play one effect on `ctx`, `delaySec` from now. */
export function playEffect(ctx: BaseAudioContext, effect: Effect, delaySec = 0): void {
  EFFECTS[effect](ctx, ctx.destination, ctx.currentTime + delaySec);
}
