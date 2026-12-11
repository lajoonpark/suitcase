import { NEUTRAL_MIX, performed } from "@/levers/levers";
import { DRUM_MIDI } from "@/music/expand";
import { BEATS_PER_BAR, LEAD_IN_BEATS } from "@/music/pitch";
import type { Timeline } from "@/music/timeline";
import type { MixState, NoteEvent, SongHeader } from "@/music/types";
import type { PlaybackEngine } from "@/song/session";
import { barToHold, selectDue, selectLate } from "./schedule";

type ToneModule = typeof import("tone");

/** The scheduler wakes this often (seconds)... */
const TICK_SEC = 0.1;
/** ...and schedules everything starting within this window (seconds). */
const HORIZON_SEC = 0.25;
/** How far back to look for late notes that are still sounding. */
const LATE_LOOKBACK_BEATS = 16;

const SAMPLE_SETS = {
  piano: {
    baseUrl: "/samples/piano/",
    notes: ["C2", "F#2", "C3", "D#3", "F#3", "A3", "C4", "D#4", "F#4", "A4", "C5", "D#5", "F#5", "A5", "C6", "F#6", "C7"],
    release: 1.2,
    volume: -2,
  },
  guitar: {
    baseUrl: "/samples/guitar/",
    notes: ["C3", "D#3", "F#3", "A3", "C4", "D#4", "F#4", "A4", "C5"],
    release: 0.8,
    volume: -9,
  },
  bass: {
    baseUrl: "/samples/bass/",
    notes: ["E1", "A#1", "E2", "A#2", "E3"],
    release: 0.4,
    volume: -4,
  },
} as const;

/** "F#2" -> "Fs2.mp3" (the sample files' naming). */
const fileFor = (note: string) => `${note.replace("#", "s")}.mp3`;

interface Voices {
  piano: import("tone").Sampler;
  guitar: import("tone").Sampler;
  bass: import("tone").Sampler;
  kick: import("tone").MembraneSynth;
  snare: import("tone").NoiseSynth;
  hat: import("tone").MetalSynth;
  filter: import("tone").Filter;
  reverb: import("tone").Reverb;
  volume: import("tone").Volume;
}

/**
 * Tone.js playback. Everything is scheduled from the shared Timeline against
 * Tone's Transport, and `nowBeat()` reads that same clock, so what you see
 * and what you hear cannot drift apart.
 */
export class AudioEngine implements PlaybackEngine {
  private tone: ToneModule | null = null;
  private voices: Voices | null = null;
  private loading: Promise<void> | null = null;
  private mix: MixState = NEUTRAL_MIX;
  private timeline: Timeline | null = null;
  private header: SongHeader | null = null;
  private bars = 0;
  private scheduled = new Set<string>();
  private repeatId: number | null = null;
  private playToken = 0;
  /** The tempo the transport is at, or on its way to. */
  private tempo = 0;
  private playing = false;
  /** The song beat at the transport's zero: songs start before beat 0, and the transport can't. */
  private origin = -LEAD_IN_BEATS;
  /** When the song on the transport starts, in audio time. Before that, the transport still answers for the last song. */
  private startsAt = 0;
  /** Where the clock stands while nothing plays: before the song, or past its end. */
  private restBeat = -LEAD_IN_BEATS;
  private endedListener: (() => void) | null = null;

  /** Load Tone and the samples. Safe to call before any user gesture. */
  preload(): Promise<void> {
    this.loading ??= this.load();
    return this.loading;
  }

  /** Unlock audio. Call from a click handler. */
  async start(): Promise<void> {
    // Resume synchronously inside the gesture when Tone is already here (Safari).
    if (this.tone) void this.tone.start();
    await this.preload();
    await this.tone!.start();
  }

  play(timeline: Timeline, header: SongHeader, fromBeat = -LEAD_IN_BEATS): void {
    const token = ++this.playToken;
    this.timeline = timeline;
    this.header = header;
    this.bars = header.bars;
    void this.preload().then(() => {
      if (token === this.playToken) this.begin(fromBeat);
    });
  }

  stop(): void {
    this.playToken++;
    this.playing = false;
    this.restBeat = -LEAD_IN_BEATS;
    if (!this.tone) return;
    const transport = this.tone.getTransport();
    if (this.repeatId !== null) transport.clear(this.repeatId);
    this.repeatId = null;
    transport.stop();
    transport.cancel();
    this.voices?.piano.releaseAll();
    this.voices?.guitar.releaseAll();
    this.voices?.bass.releaseAll();
  }

  /** Called on the main thread when a finished song reaches its end. */
  setOnEnded(fn: (() => void) | null): void {
    this.endedListener = fn;
  }

  /** The song grew (keep going): play on to the new end. */
  setBars(bars: number): void {
    this.bars = bars;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  setMix(m: MixState): void {
    this.mix = m;
    if (!this.tone || !this.voices) return;
    const v = this.voices;
    v.filter.frequency.rampTo(m.filterHz, 0.15);
    v.reverb.wet.rampTo(m.reverbWet, 0.15);
    v.volume.volume.rampTo(m.gainDb, 0.15);
    // Only when it changes: Tone can't ramp from a tempo to itself, and drops clock ticks trying.
    const tempo = this.header ? this.header.bpm * m.tempoScale : this.tempo;
    if (Math.abs(tempo - this.tempo) < 0.01) return;
    this.tempo = tempo;
    this.tone.getTransport().bpm.rampTo(tempo, 0.3);
  }

  nowBeat(): number {
    if (!this.tone || !this.playing) return this.restBeat;
    const raw = this.tone.getContext().rawContext as AudioContext;
    const latency = (raw.outputLatency || 0) + (raw.baseLatency || 0);
    const heard = this.tone.immediate() - latency;
    return heard < this.startsAt ? this.origin : Math.max(this.origin, this.beatAt(heard));
  }

  currentMix(): MixState {
    return this.mix;
  }

  bpm(): number {
    if (this.tone) return this.tone.getTransport().bpm.value;
    return this.header ? this.header.bpm * this.mix.tempoScale : 90;
  }

  private async load(): Promise<void> {
    const Tone = await import("tone");
    this.tone = Tone;
    Tone.getContext().lookAhead = 0.05;

    const volume = new Tone.Volume(this.mix.gainDb);
    const limiter = new Tone.Limiter(-1);
    const reverb = new Tone.Reverb({ decay: 3.2, preDelay: 0.02, wet: this.mix.reverbWet });
    const filter = new Tone.Filter({ type: "lowpass", frequency: this.mix.filterHz, rolloff: -12 });
    filter.chain(reverb, volume, limiter, Tone.getDestination());

    const sampler = (set: (typeof SAMPLE_SETS)[keyof typeof SAMPLE_SETS]) =>
      new Tone.Sampler({
        urls: Object.fromEntries(set.notes.map((n) => [n, fileFor(n)])),
        baseUrl: set.baseUrl,
        release: set.release,
        volume: set.volume,
      }).connect(filter);

    const kick = new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 6,
      envelope: { attack: 0.001, decay: 0.35, sustain: 0, release: 0.1 },
      volume: -4,
    }).connect(filter);
    const snare = new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.05 },
      volume: -14,
    }).connect(filter);
    const hat = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.05, release: 0.02 },
      harmonicity: 5.1,
      modulationIndex: 32,
      resonance: 6000,
      octaves: 1.5,
      volume: -30,
    }).connect(filter);
    hat.frequency.value = 250;

    this.voices = {
      piano: sampler(SAMPLE_SETS.piano),
      guitar: sampler(SAMPLE_SETS.guitar),
      bass: sampler(SAMPLE_SETS.bass),
      kick,
      snare,
      hat,
      filter,
      reverb,
      volume,
    };
    await Promise.all([Tone.loaded(), reverb.ready]);
  }

  private begin(fromBeat: number): void {
    const Tone = this.tone!;
    const transport = Tone.getTransport();
    if (this.repeatId !== null) transport.clear(this.repeatId);
    transport.stop();
    transport.cancel();
    this.scheduled.clear();
    this.tempo = this.header!.bpm * this.mix.tempoScale;
    transport.bpm.value = this.tempo;
    this.origin = fromBeat;
    transport.ticks = 0;
    this.repeatId = transport.scheduleRepeat((time) => this.tick(time), TICK_SEC, transport.seconds);
    this.playing = true;
    this.setMix(this.mix);
    this.startsAt = Tone.now() + 0.05;
    transport.start(this.startsAt);
  }

  private beatAt(time: number): number {
    const transport = this.tone!.getTransport();
    return this.origin + transport.getTicksAtTime(time) / transport.PPQ;
  }

  private endBeat(): number {
    let end = this.bars * BEATS_PER_BAR;
    for (const e of this.timeline!.all()) end = Math.max(end, e.startBeat + e.lengthBeats);
    return end;
  }

  private tick(time: number): void {
    const Tone = this.tone!;
    const timeline = this.timeline;
    if (!timeline || !this.playing) return;
    const transport = Tone.getTransport();
    const beat = this.beatAt(time);
    const bpm = transport.bpm.getValueAtTime(time);
    const secPerBeat = 60 / bpm;
    const horizon = beat + HORIZON_SEC / secPerBeat;

    for (const e of selectDue(timeline.window(beat, horizon), beat, horizon, this.scheduled)) {
      this.scheduled.add(e.id);
      const played = performed(e, this.mix);
      if (played) this.trigger(played, time + Math.max(0, played.startBeat - beat) * secPerBeat, e.lengthBeats * secPerBeat);
    }
    // Notes that arrived just after their start still play for what remains.
    for (const e of selectLate(timeline.window(beat - LATE_LOOKBACK_BEATS, beat), beat, this.scheduled)) {
      this.scheduled.add(e.id);
      this.trigger(e, time, (e.startBeat + e.lengthBeats - beat) * secPerBeat);
    }

    const streaming = timeline.completeThroughBar !== Infinity;
    if (streaming) {
      const bar = barToHold(beat, secPerBeat, timeline.completeThroughBar);
      if (bar !== null) timeline.holdBar(bar);
    } else if (beat >= this.endBeat() + 0.5) {
      this.playing = false;
      this.restBeat = beat;
      // A plain timer: Tone's Draw skips its callbacks while the tab is in the background.
      const token = this.playToken;
      setTimeout(() => {
        if (token !== this.playToken) return; // another song is on by now
        this.stop();
        this.restBeat = beat; // stay past the end, so the glass is clear until it is played again
        this.endedListener?.();
      }, Math.max(0, time - Tone.immediate()) * 1000);
    }
  }

  private trigger(e: NoteEvent, when: number, durationSec: number): void {
    const v = this.voices!;
    const velocity = Math.max(0.05, e.velocity);
    try {
      if (e.instrument === "drums") {
        if (e.midi === DRUM_MIDI.kick) v.kick.triggerAttackRelease("C1", 0.3, when, velocity);
        else if (e.midi === DRUM_MIDI.snare) v.snare.triggerAttackRelease(0.15, when, velocity);
        else v.hat.triggerAttackRelease(250, 0.04, when, velocity);
        return;
      }
      const freq = this.tone!.Frequency(e.midi, "midi").toFrequency();
      v[e.instrument].triggerAttackRelease(freq, Math.max(0.05, durationSec), when, velocity);
    } catch {
      // A voice can reject a start time that is not strictly increasing; skip that hit.
    }
  }
}
