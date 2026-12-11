import { chairOf, DEFAULT_CAST, playersOf, SOUND_NAMES, type Cast, type Sound } from "@/band/sounds";
import { NEUTRAL_MIX, performed } from "@/levers/levers";
import { touch } from "@/music/feel";
import { BEATS_PER_BAR, LEAD_IN_BEATS } from "@/music/pitch";
import type { Timeline } from "@/music/timeline";
import type { Instrument, MixState, NoteEvent, SongHeader } from "@/music/types";
import type { PlaybackEngine } from "@/song/session";
import { renderPlan, renderSong } from "./render";
import { loadSamples, needsSamples, type SampleSet, type ToneModule } from "./samples";
import { barToHold, selectDue, selectLate } from "./schedule";
import { createTextures, type Textures } from "./textures";
import { playEffect, type Effect } from "./effects";
import { createRack, createVoice, type Rack, type Voice } from "./voices";
import { encodeWav } from "./wav";

/** The scheduler wakes this often (seconds)... */
const TICK_SEC = 0.1;
/** ...and schedules everything starting within this window (seconds). */
const HORIZON_SEC = 0.25;
/** How far back to look for late notes that are still sounding. */
const LATE_LOOKBACK_BEATS = 16;
/** How hard it rains while there is a storm in the studio. */
const STORM_RAIN = 1;

/**
 * Tone.js playback. Everything is scheduled from the shared Timeline against
 * Tone's Transport, and `nowBeat()` reads that same clock, so what you see
 * and what you hear cannot drift apart.
 */
export class AudioEngine implements PlaybackEngine {
  private tone: ToneModule | null = null;
  private rack: Rack | null = null;
  private textures: Textures | null = null;
  /** Every instrument that has been unpacked so far. */
  private voices = new Map<Sound, Voice>();
  private recordings = new Map<Sound, Promise<SampleSet | null>>();
  /** Who is meant to play, and who does: an instrument still loading leaves the last one in its chair. */
  private cast: Cast = DEFAULT_CAST;
  private seats: Partial<Record<Instrument, Voice>> = {};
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
  /** The rain has come inside: it pours, whatever the knobs say. */
  private storm = false;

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

  /** Silence. The clock goes back to the song's start, or past its end, where the glass is clear. */
  stop(rest: "start" | "end" = "start"): void {
    this.playToken++;
    this.playing = false;
    // A whole bar past the end, so the glow of the last hit is gone too.
    this.restBeat = rest === "end" && this.timeline ? this.endBeat() + BEATS_PER_BAR : -LEAD_IN_BEATS;
    if (!this.tone) return;
    const transport = this.tone.getTransport();
    if (this.repeatId !== null) transport.clear(this.repeatId);
    this.repeatId = null;
    transport.stop();
    transport.cancel();
    this.textures?.stop();
    for (const voice of this.voices.values()) voice.releaseAll();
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

  /** Who plays from now on. What already sounds rings out on the instrument it was played on. */
  setCast(cast: Cast): void {
    const before = this.cast;
    this.cast = cast;
    if (!this.rack) return; // load() seats them
    for (const sound of playersOf(cast)) if (sound !== before[chairOf(sound)]) void this.seat(sound);
  }

  /** One instrument's recordings, fetched once; null when it needs none. */
  samples(sound: Sound): Promise<SampleSet | null> {
    if (!needsSamples(sound)) return Promise.resolve(null);
    let loading = this.recordings.get(sound);
    if (!loading) {
      loading = this.tone ? loadSamples(this.tone, sound) : this.preload().then(() => loadSamples(this.tone!, sound));
      this.recordings.set(sound, loading);
      loading.catch(() => this.recordings.delete(sound)); // so it can be tried again
    }
    return loading;
  }

  /** The song as a WAV file, as it would sound with this desk and this band. The song that is on plays on. */
  async render(events: NoteEvent[], header: SongHeader, mix: MixState, cast: Cast): Promise<Uint8Array> {
    await this.preload();
    const { channels, sampleRate } = await renderSong(this.tone!, renderPlan(events, header, mix), mix, cast, (sound) => this.samples(sound));
    return encodeWav(channels, sampleRate);
  }

  setMix(m: MixState): void {
    this.mix = m;
    if (!this.tone || !this.rack) return;
    this.rack.setMix(m, 0.15);
    if (this.playing) this.textures?.set({ rain: this.storm ? Math.max(m.rain, STORM_RAIN) : m.rain, crackle: m.crackle }, this.storm ? 2 : 0.15);
    // Only when it changes: Tone can't ramp from a tempo to itself, and drops clock ticks trying.
    const tempo = this.header ? this.header.bpm * m.tempoScale : this.tempo;
    if (Math.abs(tempo - this.tempo) < 0.01) return;
    this.tempo = tempo;
    this.tone.getTransport().bpm.rampTo(tempo, 0.3);
  }

  /** A storm in the studio: the rain pours while it lasts. */
  setStorm(on: boolean): void {
    if (on === this.storm) return;
    this.storm = on;
    this.setMix(this.mix);
  }

  /** A sound from the room rather than the band. Call from a click handler, like start(). */
  effect(effect: Effect, delaySec = 0): void {
    this.start()
      .then(() => playEffect(this.tone!.getContext().rawContext as BaseAudioContext, effect, delaySec))
      .catch(() => undefined);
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

    const rack = createRack(Tone, Tone.getContext(), this.mix);
    this.textures = createTextures(Tone, Tone.getContext(), rack.bus);
    await Promise.all([rack.ready, ...playersOf(DEFAULT_CAST).map((sound) => this.unpack(sound, rack))]);
    for (const sound of playersOf(DEFAULT_CAST)) this.seats[chairOf(sound)] = this.voices.get(sound);
    this.rack = rack;
    for (const sound of playersOf(this.cast)) void this.seat(sound);
    // The rest of the instruments come in behind, so a swap doesn't have to wait for them.
    for (const sound of SOUND_NAMES) void this.samples(sound).catch(() => undefined);
  }

  private async unpack(sound: Sound, rack: Rack): Promise<void> {
    const samples = await this.samples(sound);
    if (!this.voices.has(sound)) this.voices.set(sound, createVoice(this.tone!, this.tone!.getContext(), sound, samples, rack.inputs[chairOf(sound)]));
  }

  /** Give a chair its new instrument, as soon as that can be played and if it is still wanted by then. */
  private async seat(sound: Sound): Promise<void> {
    const chair = chairOf(sound);
    try {
      if (!this.voices.has(sound)) await this.unpack(sound, this.rack!);
    } catch {
      return; // the one in the chair plays on
    }
    if (this.cast[chair] === sound) this.seats[chair] = this.voices.get(sound);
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
    const everyone: MixState = { ...this.mix, out: [] }; // who sits out is silenced by the rack

    for (const e of selectDue(timeline.window(beat, horizon), beat, horizon, this.scheduled)) {
      this.scheduled.add(e.id);
      const played = performed(e, everyone);
      if (played) this.sound(played, time + Math.max(0, played.startBeat - beat) * secPerBeat, e.lengthBeats * secPerBeat);
    }
    // Notes that arrived just after their start still play for what remains.
    for (const e of selectLate(timeline.window(beat - LATE_LOOKBACK_BEATS, beat), beat, this.scheduled)) {
      this.scheduled.add(e.id);
      if (performed(e, everyone)) this.sound(e, time, (e.startBeat + e.lengthBeats - beat) * secPerBeat);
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

  private sound(e: NoteEvent, when: number, durationSec: number): void {
    const { velocity, lateSec } = touch(e);
    this.seats[e.instrument]?.play(e.midi, when + lateSec, durationSec, velocity);
  }
}
