import type { BaseContext, ToneAudioNode } from "tone";
import type { Sound } from "@/band/sounds";
import { DRUM_MIDI } from "@/music/expand";
import { INSTRUMENTS, type Instrument, type MixState } from "@/music/types";
import { RECORDED, type SampleSet, type ToneModule } from "./samples";

/** One instrument, ready to play. */
export interface Voice {
  /** `when` in audio time. A note the instrument can't take is skipped. */
  play(midi: number, when: number, durationSec: number, velocity: number): void;
  releaseAll(): void;
}

/** One part of the way from the instruments to the speakers. */
interface Stretch {
  setMix(mix: MixState, rampSec: number): void;
}

/** A volume for each player, then brightness. */
interface Channels extends Stretch {
  inputs: Record<Instrument, ToneAudioNode>;
}

/** Space, loudness, and a limiter before the speakers. */
interface Master extends Stretch {
  input: ToneAudioNode;
  /** The volume node, after brightness and reverb: ambient layers plug in here. */
  bus: ToneAudioNode;
  ready: Promise<void>;
}

/** What the instruments play into: the channels, then the master. */
export type Rack = Channels & Omit<Master, "input">;

// Every node is given its context. Left out, Tone takes whichever is global at
// that moment, and a song being saved as audio has a context of its own.

/** Cymbals are all treble: where the others are softened, they would be gone. */
const drumFilterHz = (filterHz: number) => Math.min(20000, filterHz * 4);
/** Half the volume sounds about half as loud. A player who sits out plays on, unheard, so they can come back mid-note. */
const gainOf = (mix: MixState, chair: Instrument) => (mix.out.includes(chair) ? 0 : mix.volumes[chair] ** 2);

/** Sound up to here passes as it is; above it, it is bent towards 1. */
const BEND = 0.7;
/** The loudest the bend can take in. */
const HEADROOM = 4;

/** Drum hits are over before the limiter acts, and above 1 the speakers crackle. */
export function soften(x: number): number {
  const over = Math.abs(x) - BEND;
  return over <= 0 ? x : Math.sign(x) * (BEND + (1 - BEND) * Math.tanh(over / (1 - BEND)));
}

/** Everything here only adds up, so an audio file can be made in short takes that are laid over each other. */
export function createChannels(tone: ToneModule, context: BaseContext, mix: MixState, output: ToneAudioNode): Channels {
  const filter = new tone.Filter({ context, type: "lowpass", frequency: mix.filterHz, rolloff: -12 }).connect(output);
  const drumFilter = new tone.Filter({ context, type: "lowpass", frequency: drumFilterHz(mix.filterHz), rolloff: -12 }).connect(output);
  const channel = (chair: Instrument, next: ToneAudioNode) => new tone.Gain({ context, gain: gainOf(mix, chair) }).connect(next);
  const inputs = { piano: channel("piano", filter), guitar: channel("guitar", filter), bass: channel("bass", filter), drums: channel("drums", drumFilter) };
  return {
    inputs,
    setMix(m, rampSec) {
      filter.frequency.rampTo(m.filterHz, rampSec);
      drumFilter.frequency.rampTo(drumFilterHz(m.filterHz), rampSec);
      for (const chair of INSTRUMENTS) inputs[chair].gain.rampTo(gainOf(m, chair), rampSec);
    },
  };
}

/** The limiter and the bend go by how loud the whole band is, so they have to hear all of it at once. */
export function createMaster(tone: ToneModule, context: BaseContext, mix: MixState): Master {
  const volume = new tone.Volume({ context, volume: mix.gainDb });
  const limiter = new tone.Limiter({ context, threshold: -1 });
  // A wave shaper only takes in -1 to 1, so the sound goes in smaller and comes out right.
  const intoBend = new tone.Gain({ context, gain: 1 / HEADROOM });
  const bend = new tone.WaveShaper({ context, mapping: (x: number) => soften(x * HEADROOM), length: 8193 });
  const reverb = new tone.Reverb({ context, decay: 3.2, preDelay: 0.02, wet: mix.reverbWet });
  reverb.chain(volume, limiter, intoBend, bend, context.destination);
  return {
    input: reverb,
    bus: volume,
    ready: reverb.ready,
    setMix(m, rampSec) {
      reverb.wet.rampTo(m.reverbWet, rampSec);
      volume.volume.rampTo(m.gainDb, rampSec);
    },
  };
}

export function createRack(tone: ToneModule, context: BaseContext, mix: MixState): Rack {
  const master = createMaster(tone, context, mix);
  const channels = createChannels(tone, context, mix, master.input);
  return {
    inputs: channels.inputs,
    bus: master.bus,
    ready: master.ready,
    setMix(m, rampSec) {
      channels.setMix(m, rampSec);
      master.setMix(m, rampSec);
    },
  };
}

type Play = Voice["play"];
type Hit = (when: number, velocity: number) => void;

const MIN_NOTE_SEC = 0.05;
const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** A synth can reject a start time that is not strictly later than its last: skip that note, not the song. */
const careful =
  (play: Play): Play =>
  (midi, when, durationSec, velocity) => {
    try {
      play(midi, when, Math.max(MIN_NOTE_SEC, durationSec), velocity);
    } catch {
      // skipped
    }
  };

const drums = (kick: Hit, snare: Hit, hat: Hit): Voice => ({
  play: careful((midi, when, _durationSec, velocity) => {
    if (midi === DRUM_MIDI.kick) kick(when, velocity);
    else if (midi === DRUM_MIDI.snare) snare(when, velocity);
    else hat(when, velocity);
  }),
  releaseAll() {}, // over before anyone could let go
});

/** Build the instrument that makes this sound. Recorded sounds need their samples. */
export function createVoice(tone: ToneModule, context: BaseContext, sound: Sound, samples: SampleSet | null, output: ToneAudioNode): Voice {
  const recorded = RECORDED[sound];
  if (recorded) {
    const { release, volume } = recorded;
    const sampler = new tone.Sampler({ context, urls: samples!, release, volume }).connect(output);
    return {
      play: careful((midi, when, durationSec, velocity) => void sampler.triggerAttackRelease(hertz(midi), durationSec, when, velocity)),
      releaseAll: () => void sampler.releaseAll(),
    };
  }

  switch (sound) {
    case "music box": {
      const synth = new tone.PolySynth({
        context,
        voice: tone.FMSynth,
        maxPolyphony: 24,
        volume: 2,
        options: {
          harmonicity: 4,
          modulationIndex: 1.2,
          envelope: { attack: 0.001, decay: 1.4, sustain: 0, release: 1.2 },
          modulationEnvelope: { attack: 0.001, decay: 0.15, sustain: 0, release: 0.1 },
        },
      }).connect(output);
      return {
        play: careful((midi, when, durationSec, velocity) => void synth.triggerAttackRelease(hertz(midi), durationSec, when, velocity)),
        releaseAll: () => void synth.releaseAll(),
      };
    }

    case "synth bass": {
      const synth = new tone.MonoSynth({
        context,
        volume: -10,
        oscillator: { type: "sawtooth" },
        envelope: { attack: 0.01, decay: 0.25, sustain: 0.5, release: 0.15 },
        filter: { Q: 2, type: "lowpass", rolloff: -24 },
        filterEnvelope: { attack: 0.01, decay: 0.2, sustain: 0.4, release: 0.2, baseFrequency: 90, octaves: 2.6 },
      }).connect(output);
      return {
        play: careful((midi, when, durationSec, velocity) => void synth.triggerAttackRelease(hertz(midi), durationSec, when, velocity)),
        releaseAll: () => void synth.triggerRelease(),
      };
    }

    case "brushes": {
      const kick = new tone.MembraneSynth({
        context,
        oscillator: { type: "triangle" },
        pitchDecay: 0.03,
        octaves: 4,
        envelope: { attack: 0.002, decay: 0.2, sustain: 0, release: 0.1 },
        volume: 1,
      }).connect(output);
      const snare = new tone.NoiseSynth({
        context,
        noise: { type: "pink" },
        envelope: { attack: 0.02, decay: 0.22, sustain: 0, release: 0.08 },
        volume: 5,
      }).connect(output);
      const air = new tone.Filter({ context, type: "highpass", frequency: 5000 }).connect(output);
      const hat = new tone.NoiseSynth({
        context,
        noise: { type: "white" },
        envelope: { attack: 0.004, decay: 0.09, sustain: 0, release: 0.03 },
        volume: -4,
      }).connect(air);
      return drums(
        (when, v) => void kick.triggerAttackRelease("F#1", 0.2, when, v),
        (when, v) => void snare.triggerAttackRelease(0.2, when, v),
        (when, v) => void hat.triggerAttackRelease(0.06, when, v),
      );
    }

    case "drum machine": {
      const kick = new tone.MembraneSynth({
        context,
        oscillator: { type: "triangle" },
        pitchDecay: 0.08,
        octaves: 8,
        envelope: { attack: 0.001, decay: 0.9, sustain: 0, release: 0.2 },
        volume: -2,
      }).connect(output);
      const snare = new tone.NoiseSynth({
        context,
        noise: { type: "white" },
        envelope: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.05 },
        volume: -4,
      }).connect(output);
      const snap = new tone.Synth({
        context,
        oscillator: { type: "triangle" },
        envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.05 },
        volume: -5,
      }).connect(output);
      const hat = new tone.MetalSynth({
        context,
        envelope: { attack: 0.001, decay: 0.035, release: 0.01 },
        harmonicity: 5.1,
        modulationIndex: 32,
        resonance: 8000,
        octaves: 1.5,
        volume: -8,
      }).connect(output);
      return drums(
        (when, v) => void kick.triggerAttackRelease("G1", 0.6, when, v),
        (when, v) => {
          snare.triggerAttackRelease(0.18, when, v);
          snap.triggerAttackRelease(185, 0.08, when, v);
        },
        (when, v) => void hat.triggerAttackRelease(250, 0.03, when, v),
      );
    }

    default: {
      const kick = new tone.MembraneSynth({
        context,
        oscillator: { type: "triangle" },
        pitchDecay: 0.04,
        octaves: 6,
        envelope: { attack: 0.001, decay: 0.35, sustain: 0, release: 0.1 },
        volume: 0,
      }).connect(output);
      const snare = new tone.NoiseSynth({
        context,
        noise: { type: "white" },
        envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.05 },
        volume: -1,
      }).connect(output);
      const hat = new tone.MetalSynth({
        context,
        envelope: { attack: 0.001, decay: 0.05, release: 0.02 },
        harmonicity: 5.1,
        modulationIndex: 32,
        resonance: 6000,
        octaves: 1.5,
        volume: -15,
      }).connect(output);
      hat.frequency.value = 250;
      return drums(
        (when, v) => void kick.triggerAttackRelease("A1", 0.3, when, v),
        (when, v) => void snare.triggerAttackRelease(0.15, when, v),
        (when, v) => void hat.triggerAttackRelease(250, 0.04, when, v),
      );
    }
  }
}
