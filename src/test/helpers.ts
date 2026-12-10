import { eventId, type Instrument, type NoteEvent } from "@/music/types";

/** A NoteEvent with velocity 0.7 and the standard id. */
export function ev(instrument: Instrument, midi: number, startBeat: number, length = 1): NoteEvent {
  return { id: eventId(instrument, midi, startBeat), instrument, midi, startBeat, lengthBeats: length, velocity: 0.7 };
}
