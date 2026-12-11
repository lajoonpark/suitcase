import { Midi } from "@tonejs/midi";
import { DEFAULT_CAST, gmProgram, type Cast } from "@/band/sounds";
import { performed } from "@/levers/levers";
import { INSTRUMENTS, MAX_VOLUME, type Instrument, type MixState, type NoteEvent, type SongHeader } from "@/music/types";

/** Drums are on channel 10, counted from 1: General MIDI's percussion. */
const CHANNELS: Record<Instrument, number> = { piano: 0, guitar: 1, bass: 2, drums: 9 };
/** MIDI's "channel volume" control. Its steps sound as ours do: half is about half as loud. */
const CHANNEL_VOLUME = 7;

/**
 * One .mid file with a track per player, matching what you hear: tempo, loudness,
 * density and swing are as the desk has them, and each track says which instrument
 * plays it and how loud. Reverb and brightness have no MIDI equivalent.
 */
export function exportMidi(events: NoteEvent[], header: SongHeader, mix: MixState, cast: Cast = DEFAULT_CAST): Uint8Array {
  const midi = new Midi();
  const ppq = midi.header.ppq;
  midi.header.name = header.title;
  midi.header.setTempo(header.bpm * mix.tempoScale);
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [4, 4] });
  // @tonejs/midi 2.x writes key signatures out of the valid -7..7 range, so the key goes in as text.
  midi.header.meta.push({ ticks: 0, type: "text", text: `Key: ${header.key} ${header.scale}` });

  const gain = 10 ** (mix.gainDb / 20);
  const playable = events.filter((e) => !e.filler).flatMap((e) => performed(e, mix) ?? []);
  const balanced = INSTRUMENTS.some((chair) => mix.volumes[chair] !== 1);
  for (const instrument of INSTRUMENTS) {
    const notes = playable.filter((e) => e.instrument === instrument).sort((a, b) => a.startBeat - b.startBeat);
    if (!notes.length) continue;
    const track = midi.addTrack();
    const sound = cast[instrument];
    track.name = sound[0].toUpperCase() + sound.slice(1);
    track.channel = CHANNELS[instrument];
    track.instrument.number = gmProgram(sound);
    if (balanced) track.addCC({ number: CHANNEL_VOLUME, value: mix.volumes[instrument] / MAX_VOLUME, ticks: 0 });
    // A note-off ends every note of its pitch, so a note has to be over before the next one like it.
    const nextStart = new Map<number, number>();
    for (const e of notes.toReversed()) {
      const ticks = Math.round(e.startBeat * ppq);
      const room = (nextStart.get(e.midi) ?? Infinity) - ticks;
      nextStart.set(e.midi, ticks);
      track.addNote({
        midi: e.midi,
        ticks,
        durationTicks: Math.max(1, Math.min(room, Math.round(e.lengthBeats * ppq))),
        // Velocity 0 means note-off in MIDI, so the quietest note is 1/127.
        velocity: Math.min(1, Math.max(1 / 127, e.velocity * gain)),
      });
    }
  }
  return midi.toArray();
}

/** "suitcase-empty-rooms.mid" */
export function songFileName(title: string, ending: "mid" | "wav"): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `suitcase-${slug || "song"}.${ending}`;
}
