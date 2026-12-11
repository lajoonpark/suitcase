import type { BaseContext, ToneAudioNode } from "tone";
import type { Sound } from "@/band/sounds";
import { DRUM_MIDI } from "@/music/expand";
import type { MixState } from "@/music/types";
import { RECORDED, type SampleSet, type ToneModule } from "./samples";

/** One instrument, ready to play. */
export interface Voice {
  /** `when` in audio time. A note the instrument can't take is skipped. */
  play(midi: number, when: number, durationSec: number, velocity: number): void;
  releaseAll(): void;
}

/** What every instrument plays into: brightness, space, loudness, and a limiter before the speakers. */
export interface Rack {
  input: ToneAudioNode;
  ready: Promise<void>;
  setMix(mix: MixState, rampSec: number): void;
}

// Every node is given its context. Left out, Tone takes whichever is global at
// that moment, and a song being saved as audio has a context of its own.

export function createRack(tone: ToneModule, context: BaseContext, mix: MixState): Rack {
  const volume = new tone.Volume({ context, volume: mix.gainDb });
  const limiter = new tone.Limiter({ context, threshold: -1 });
  const reverb = new tone.Reverb({ context, decay: 3.2, preDelay: 0.02, wet: mix.reverbWet });
  const filter = new tone.Filter({ context, type: "lowpass", frequency: mix.filterHz, rolloff: -12 });
  filter.chain(reverb, volume, limiter, context.destination);
  return {
    input: filter,
    ready: reverb.ready,
    setMix(m, rampSec) {
      filter.frequency.rampTo(m.filterHz, rampSec);
      reverb.wet.rampTo(m.reverbWet, rampSec);
      volume.volume.rampTo(m.gainDb, rampSec);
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
        pitchDecay: 0.03,
        octaves: 4,
        envelope: { attack: 0.002, decay: 0.2, sustain: 0, release: 0.1 },
        volume: -8,
      }).connect(output);
      const snare = new tone.NoiseSynth({
        context,
        noise: { type: "pink" },
        envelope: { attack: 0.02, decay: 0.22, sustain: 0, release: 0.08 },
        volume: -13,
      }).connect(output);
      const air = new tone.Filter({ context, type: "highpass", frequency: 7000 }).connect(output);
      const hat = new tone.NoiseSynth({
        context,
        noise: { type: "white" },
        envelope: { attack: 0.004, decay: 0.07, sustain: 0, release: 0.03 },
        volume: -23,
      }).connect(air);
      return drums(
        (when, v) => void kick.triggerAttackRelease("C1", 0.2, when, v),
        (when, v) => void snare.triggerAttackRelease(0.2, when, v),
        (when, v) => void hat.triggerAttackRelease(0.06, when, v),
      );
    }

    case "drum machine": {
      const kick = new tone.MembraneSynth({
        context,
        pitchDecay: 0.08,
        octaves: 8,
        envelope: { attack: 0.001, decay: 0.9, sustain: 0, release: 0.2 },
        volume: -6,
      }).connect(output);
      const snare = new tone.NoiseSynth({
        context,
        noise: { type: "white" },
        envelope: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.05 },
        volume: -18,
      }).connect(output);
      const snap = new tone.Synth({
        context,
        oscillator: { type: "triangle" },
        envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.05 },
        volume: -14,
      }).connect(output);
      const hat = new tone.MetalSynth({
        context,
        envelope: { attack: 0.001, decay: 0.035, release: 0.01 },
        harmonicity: 5.1,
        modulationIndex: 32,
        resonance: 8000,
        octaves: 1.5,
        volume: -28,
      }).connect(output);
      return drums(
        (when, v) => void kick.triggerAttackRelease("C1", 0.6, when, v),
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
        pitchDecay: 0.04,
        octaves: 6,
        envelope: { attack: 0.001, decay: 0.35, sustain: 0, release: 0.1 },
        volume: -4,
      }).connect(output);
      const snare = new tone.NoiseSynth({
        context,
        noise: { type: "white" },
        envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.05 },
        volume: -14,
      }).connect(output);
      const hat = new tone.MetalSynth({
        context,
        envelope: { attack: 0.001, decay: 0.05, release: 0.02 },
        harmonicity: 5.1,
        modulationIndex: 32,
        resonance: 6000,
        octaves: 1.5,
        volume: -30,
      }).connect(output);
      hat.frequency.value = 250;
      return drums(
        (when, v) => void kick.triggerAttackRelease("C1", 0.3, when, v),
        (when, v) => void snare.triggerAttackRelease(0.15, when, v),
        (when, v) => void hat.triggerAttackRelease(250, 0.04, when, v),
      );
    }
  }
}
