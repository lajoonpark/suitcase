import { Midi } from "@tonejs/midi";
import { performed } from "@/levers/levers";
import type { Instrument, MixState, NoteEvent, SongHeader } from "@/music/types";

const TRACKS: { instrument: Instrument; name: string; channel: number }[] = [
  { instrument: "piano", name: "Piano", channel: 0 },
  { instrument: "guitar", name: "Guitar", channel: 1 },
  { instrument: "bass", name: "Bass", channel: 2 },
  { instrument: "drums", name: "Drums", channel: 9 }, // GM percussion: channel 10
];

/**
 * One .mid file with a track per instrument, matching what you hear: tempo,
 * loudness, density and swing are as the desk has them; reverb and brightness
 * have no MIDI equivalent.
 */
export function exportMidi(events: NoteEvent[], header: SongHeader, mix: MixState): Uint8Array {
  const midi = new Midi();
  const ppq = midi.header.ppq;
  midi.header.name = header.title;
  midi.header.setTempo(header.bpm * mix.tempoScale);
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [4, 4] });
  // @tonejs/midi 2.x writes key signatures out of the valid -7..7 range, so the key goes in as text.
  midi.header.meta.push({ ticks: 0, type: "text", text: `Key: ${header.key} ${header.scale}` });

  const gain = 10 ** (mix.gainDb / 20);
  const playable = events.filter((e) => !e.filler).flatMap((e) => performed(e, mix) ?? []);
  for (const { instrument, name, channel } of TRACKS) {
    const notes = playable.filter((e) => e.instrument === instrument).sort((a, b) => a.startBeat - b.startBeat);
    if (!notes.length) continue;
    const track = midi.addTrack();
    track.name = name;
    track.channel = channel;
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

export function midiFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `suitcase-${slug || "song"}.mid`;
}
