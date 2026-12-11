import type { BaseContext, ToneAudioNode } from "tone";
import { chairOf, type Sound } from "@/band/sounds";
import { DRUM_MIDI } from "@/music/expand";
import { INSTRUMENTS, type Instrument, type MixState } from "@/music/types";
import { DRUM_TAKES, RECORDED, type SampleSet, type ToneModule } from "./samples";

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

/**
 * Two ways into the master. The melody and the chords stand in the room; bass and
 * drums stand close, with only a touch of the room on them, or the low end blurs.
 */
export interface Places {
  room: ToneAudioNode;
  close: ToneAudioNode;
}

/** Which of the two a player stands in. */
export const placeOf = (chair: Instrument): keyof Places => (chair === "bass" || chair === "drums" ? "close" : "room");

/** Space, loudness, and a limiter before the speakers. */
interface Master extends Stretch {
  inputs: Places;
  /** The volume node, after brightness and reverb: ambient layers plug in here. */
  bus: ToneAudioNode;
  ready: Promise<void>;
}

/** What the instruments play into: the channels, then the master. */
export type Rack = Channels & Omit<Master, "inputs">;

// Every node is given its context. Left out, Tone takes whichever is global at
// that moment, and a song being saved as audio has a context of its own.

/** Cymbals are all treble: where the others are softened, they would be gone. */
const drumFilterHz = (filterHz: number) => Math.min(20000, filterHz * 4);
/** Half the volume sounds about half as loud. A player who sits out plays on, unheard, so they can come back mid-note. */
const gainOf = (mix: MixState, chair: Instrument) => (mix.out.includes(chair) ? 0 : mix.volumes[chair] ** 2);

/** Where each player stands, -1 (left) to 1 (right). The low end stays in the middle. */
const STANDS: Record<Instrument, number> = { piano: 0.2, guitar: -0.35, bass: 0, drums: 0 };

/** How much of the room bass and drums get, next to the others. */
const CLOSE_SEND = 0.45;
/** The room takes nothing below this: a kick or a low note that rings on is mud. */
const ROOM_CUT_HZ = 250;
/** Dry and wet at equal power, so more room doesn't mean less sound. */
const roomMix = (wet: number) => ({ dry: Math.cos((wet * Math.PI) / 2), send: Math.sin((wet * Math.PI) / 2) });

/** The recordings are dark: melody and chords get this much more treble (dB), from here up. */
const PRESENCE = { gain: 6, frequency: 2500 };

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
export function createChannels(tone: ToneModule, context: BaseContext, mix: MixState, outputs: Places): Channels {
  const filter = new tone.Filter({ context, type: "lowpass", frequency: mix.filterHz, rolloff: -12 }).connect(new tone.Filter({ context, type: "highshelf", ...PRESENCE }).connect(outputs.room));
  const bassFilter = new tone.Filter({ context, type: "lowpass", frequency: mix.filterHz, rolloff: -12 }).connect(outputs.close);
  const drumFilter = new tone.Filter({ context, type: "lowpass", frequency: drumFilterHz(mix.filterHz), rolloff: -12 }).connect(outputs.close);
  // Two channels in, or Tone makes stereo recordings mono first.
  const channel = (chair: Instrument, next: ToneAudioNode) =>
    new tone.Gain({ context, gain: gainOf(mix, chair) }).connect(new tone.Panner({ context, pan: STANDS[chair], channelCount: 2 }).connect(next));
  const inputs = { piano: channel("piano", filter), guitar: channel("guitar", filter), bass: channel("bass", bassFilter), drums: channel("drums", drumFilter) };
  return {
    inputs,
    setMix(m, rampSec) {
      filter.frequency.rampTo(m.filterHz, rampSec);
      bassFilter.frequency.rampTo(m.filterHz, rampSec);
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
  volume.chain(limiter, intoBend, bend, context.destination);

  const reverb = new tone.Reverb({ context, decay: 2.6, preDelay: 0.025, wet: 1 }).connect(volume);
  const intoReverb = new tone.Filter({ context, type: "highpass", frequency: ROOM_CUT_HZ, rolloff: -12 }).connect(reverb);
  const { dry, send } = roomMix(mix.reverbWet);
  const room = new tone.Gain({ context });
  const roomDry = new tone.Gain({ context, gain: dry }).connect(volume);
  const roomSend = new tone.Gain({ context, gain: send }).connect(intoReverb);
  room.fan(roomDry, roomSend);
  const close = new tone.Gain({ context });
  const closeSend = new tone.Gain({ context, gain: send * CLOSE_SEND }).connect(intoReverb);
  close.fan(volume, closeSend);
  return {
    inputs: { room, close },
    bus: volume,
    ready: reverb.ready,
    setMix(m, rampSec) {
      const now = roomMix(m.reverbWet);
      roomDry.gain.rampTo(now.dry, rampSec);
      roomSend.gain.rampTo(now.send, rampSec);
      closeSend.gain.rampTo(now.send * CLOSE_SEND, rampSec);
      volume.volume.rampTo(m.gainDb, rampSec);
    },
  };
}

export function createRack(tone: ToneModule, context: BaseContext, mix: MixState): Rack {
  const master = createMaster(tone, context, mix);
  const channels = createChannels(tone, context, mix, master.inputs);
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

/** From here on a drum is hit hard. */
const HARD_HIT = 0.75;
/** How loud the recordings of each drum are next to each other: they were all brought to one peak. */
const DRUM_LEVELS = { kick: 1, snare: 1, hat: 0.65 };

/** Recorded drums: every drum has soft and hard hits, dealt out in turn so that no two in a row are the same. */
function recordedDrums(tone: ToneModule, context: BaseContext, samples: SampleSet, { release, volume }: { release: number; volume: number }, output: ToneAudioNode): Voice {
  // A sampler finds its recordings by pitch, so each hit gets a key of its own.
  const keys = new Map(Object.keys(samples).map((name, i) => [name, 36 + i]));
  const urls = Object.fromEntries([...keys].map(([name, key]) => [key, samples[name]]));
  const sampler = new tone.Sampler({ context, urls, release, volume }).connect(output);
  const hitter = (drum: keyof typeof DRUM_LEVELS): Hit => {
    let turn = 0;
    return (when, velocity) => {
      const take = (turn++ % DRUM_TAKES) + 1 + (velocity >= HARD_HIT ? DRUM_TAKES : 0);
      sampler.triggerAttackRelease(hertz(keys.get(`${drum}${take}`)!), 1, when, velocity * DRUM_LEVELS[drum]);
    };
  };
  return drums(hitter("kick"), hitter("snare"), hitter("hat"));
}

/** Build the instrument that makes this sound. Recorded sounds need their samples. */
export function createVoice(tone: ToneModule, context: BaseContext, sound: Sound, samples: SampleSet | null, output: ToneAudioNode): Voice {
  const recorded = RECORDED[sound];
  if (recorded) {
    if (chairOf(sound) === "drums") return recordedDrums(tone, context, samples!, recorded, output);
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

    default:
      throw new Error(`No way to make the sound of ${sound}`);
  }
}
