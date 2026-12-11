import type { Cast, Sound } from "@/band/sounds";
import { performed } from "@/levers/levers";
import { touch } from "@/music/feel";
import type { Instrument, MixState, NoteEvent, SongHeader } from "@/music/types";
import { breather } from "./breathe";
import type { SampleSet, ToneModule } from "./samples";
import { createTextures } from "./textures";
import { createChannels, createMaster, createVoice, placeOf, type Places, type Voice } from "./voices";

/** The longest audio file: ten minutes is 100 MB already. */
export const MAX_RENDER_SEC = 600;
/** Time for the last note and the room to ring out. */
const TAIL_SEC = 4;

const SAMPLE_RATE = 44100;
/**
 * The browser works on every note of a recording for all of its length, so twice
 * the song would take four times as long. In short takes it only takes twice.
 */
const TAKE_SEC = 3;
/** Time for an instrument to fall silent after its last note in a take. */
const RING_SEC = 2;
/** A drum hit is made of many oscillators and noise, and a song has thousands. So each kind is recorded a few times, and those are dealt out in turn. */
const HIT_RECORDINGS = 3;
/** Every drum is silent again by then. */
const HIT_SEC = 1.5;
/** Takes made at the same time. The song that is on needs a processor too. */
const AT_ONCE = () => Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 2));

export interface PlannedNote {
  event: NoteEvent;
  atSec: number;
  durationSec: number;
}

/** When each note sounds in an audio file of the song, with the desk as it is in `mix`. `cut`: the song goes on after the file ends. */
export function renderPlan(events: NoteEvent[], header: SongHeader, mix: MixState): { notes: PlannedNote[]; seconds: number; cut: boolean } {
  const secPerBeat = 60 / (header.bpm * mix.tempoScale);
  const all = events
    .filter((e) => !e.filler)
    .flatMap((e) => performed(e, mix) ?? [])
    .map((event) => ({ event, atSec: Math.max(0, event.startBeat * secPerBeat), durationSec: event.lengthBeats * secPerBeat }))
    .sort((a, b) => a.atSec - b.atSec);
  const end = all.reduce((latest, n) => Math.max(latest, n.atSec + n.durationSec), 0);
  const cut = end > MAX_RENDER_SEC;
  return { notes: all.filter((n) => n.atSec < MAX_RENDER_SEC), seconds: Math.min(MAX_RENDER_SEC, end + TAIL_SEC), cut };
}

/** The notes that start in each stretch of TAKE_SEC. */
function takesOf(notes: PlannedNote[]): { fromSec: number; notes: PlannedNote[] }[] {
  const takes = new Map<number, PlannedNote[]>();
  for (const note of notes) {
    const take = Math.floor(note.atSec / TAKE_SEC);
    takes.set(take, [...(takes.get(take) ?? []), note]);
  }
  return [...takes].map(([take, notes]) => ({ fromSec: take * TAKE_SEC, notes }));
}

/**
 * The song as it would sound with this desk and this band, in stereo. It is played
 * by a second band in contexts of its own, so the song that is on plays on.
 * (Tone.Offline would do the same, but it swaps the context that song reads its clock from.)
 */
export async function renderSong(
  tone: ToneModule,
  { notes, seconds }: Pick<ReturnType<typeof renderPlan>, "notes" | "seconds">,
  mix: MixState,
  cast: Cast,
  samplesOf: (sound: Sound) => Promise<SampleSet | null>,
): Promise<{ channels: Float32Array[]; sampleRate: number }> {
  const chairs = [...new Set(notes.map((n) => n.event.instrument))];
  const samples = new Map(await Promise.all(chairs.map(async (chair) => [chair, await samplesOf(cast[chair])] as const)));

  const context = new tone.OfflineContext(2, seconds, SAMPLE_RATE);
  const master = createMaster(tone, context, mix);
  /** What is played in each place, laid together. A place nobody stands in has none: ten minutes is 200 MB. */
  const places: Partial<Record<keyof Places, AudioBuffer>> = {};
  for (const chair of chairs) places[placeOf(chair)] ??= context.createBuffer(2, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);

  /** Play these notes by themselves, counted from `fromSec`, up to the point where the last of them is silent. */
  const play = async (notes: PlannedNote[], fromSec: number, seconds: number): Promise<Float32Array[]> => {
    const own = new tone.OfflineContext(2, seconds, SAMPLE_RATE);
    const { inputs } = createChannels(tone, own, mix, { room: own.destination, close: own.destination });
    const seats: Partial<Record<Instrument, Voice>> = {};
    const breathe = breather();
    for (const { event, atSec, durationSec } of notes) {
      const chair = event.instrument;
      const { velocity, lateSec } = touch(event);
      await breathe();
      seats[chair] ??= createVoice(tone, own, cast[chair], samples.get(chair)!, inputs[chair]);
      seats[chair].play(event.midi, atSec - fromSec + lateSec, durationSec, velocity);
    }
    const played = (await own.render(false)).get()!;
    return [played.getChannelData(0), played.getChannelData(1)];
  };

  const lay = (place: keyof Places, recording: Float32Array[], atSec: number) => {
    const at = Math.round(atSec * SAMPLE_RATE);
    recording.forEach((from, c) => {
      const into = places[place]!.getChannelData(c);
      for (let i = 0, n = Math.min(from.length, into.length - at); i < n; i++) into[at + i] += from[i];
    });
  };

  const layDrums = async () => {
    const kinds = new Map<string, PlannedNote[]>();
    for (const note of notes) {
      if (note.event.instrument !== "drums") continue;
      const kind = `${note.event.midi} ${touch(note.event).velocity.toFixed(2)}`;
      kinds.set(kind, [...(kinds.get(kind) ?? []), note]);
    }
    const breathe = breather();
    for (const hits of kinds.values()) {
      const count = Math.min(HIT_RECORDINGS, hits.length);
      const recordings = await play(hits.slice(0, count).map((hit, i) => ({ ...hit, atSec: i * HIT_SEC })), 0, count * HIT_SEC);
      for (const [i, hit] of hits.entries()) {
        const from = (i % count) * HIT_SEC * SAMPLE_RATE;
        lay("close", recordings.map((channel) => channel.subarray(from, from + HIT_SEC * SAMPLE_RATE)), hit.atSec);
        await breathe();
      }
    }
  };

  // Each place by itself: the master treats them differently.
  const takes = (["room", "close"] as const).flatMap((place) =>
    takesOf(notes.filter((n) => n.event.instrument !== "drums" && placeOf(n.event.instrument) === place)).map((take) => ({ ...take, place })),
  );
  const layTakes = async () => {
    for (let take = takes.shift(); take; take = takes.shift()) {
      const end = Math.max(...take.notes.map((n) => n.atSec + n.durationSec));
      lay(take.place, await play(take.notes, take.fromSec, end - take.fromSec + RING_SEC), take.fromSec);
    }
  };
  await Promise.all([layDrums(), ...Array.from({ length: AT_ONCE() }, layTakes)]);

  await master.ready;
  for (const place of ["room", "close"] as const) {
    const played = places[place];
    if (played) new tone.ToneBufferSource({ context, url: new tone.ToneAudioBuffer(played) }).connect(master.inputs[place]).start(0);
  }
  if (mix.rain > 0 || mix.crackle > 0) {
    const textures = createTextures(tone, context, master.bus);
    textures.set({ rain: mix.rain, crackle: mix.crackle }, 0);
    textures.fadeOut(Math.max(0, seconds - 2), seconds);
  }
  // Skip Tone's offline clock loop (~206k synchronous ticks for 10 min): nothing on the master context uses it.
  const song = await (context.rawContext as OfflineAudioContext).startRendering();
  return { channels: [song.getChannelData(0), song.getChannelData(1)], sampleRate: SAMPLE_RATE };
}
