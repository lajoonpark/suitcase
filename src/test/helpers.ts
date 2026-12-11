import { parseLevers } from "@/levers/levers";
import { eventId, type Instrument, type KnobSpec, type NoteEvent } from "@/music/types";

/** A NoteEvent with velocity 0.7 and the standard id. */
export function ev(instrument: Instrument, midi: number, startBeat: number, length = 1): NoteEvent {
  return { id: eventId(instrument, midi, startBeat), instrument, midi, startBeat, lengthBeats: length, velocity: 0.7 };
}

/** A KnobSpec of kind "knob" from a lever string like "space:+". */
export function k(label: string, value: number, levers: string): KnobSpec {
  return { kind: "knob", label, value, levers: parseLevers(levers) };
}

/** jsdom can't open a popover, and what is in a closed one has no name. Shows them all, for the rest of the file. */
export function openPopovers(): void {
  document.body.append(Object.assign(document.createElement("style"), { textContent: "[popover] { display: block !important }" }));
}
