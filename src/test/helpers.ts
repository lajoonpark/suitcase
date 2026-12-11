import { sadExample } from "@/lang/fixtures/sad";
import { NO_TRIMS, parseLevers } from "@/levers/levers";
import { USUAL_VOLUMES, eventId, type Instrument, type KnobSpec, type NoteEvent } from "@/music/types";
import type { SharedTape } from "@/tape/tape";

/** A NoteEvent with velocity 0.7 and the standard id. */
export function ev(instrument: Instrument, midi: number, startBeat: number, length = 1): NoteEvent {
  return { id: eventId(instrument, midi, startBeat), instrument, midi, startBeat, lengthBeats: length, velocity: 0.7 };
}

/** A KnobSpec of kind "knob" from a lever string like "space:+". */
export function k(label: string, value: number, levers: string): KnobSpec {
  return { kind: "knob", label, value, levers: parseLevers(levers) };
}

/** "Empty Rooms", eight bars, with the desk as it comes. */
export const tape = (): SharedTape => ({
  v: 1,
  prompt: "a sad, lonely melody",
  program: sadExample,
  desk: { trims: NO_TRIMS, out: [], notes: {}, volumes: USUAL_VOLUMES },
});

/** jsdom can't open a popover, and what is in a closed one has no name. Shows them all, for the rest of the file. */
export function openPopovers(): void {
  document.body.append(Object.assign(document.createElement("style"), { textContent: "[popover] { display: block !important }" }));
}

/** jsdom has the dialog element, but not showModal(). */
export function openDialogs(): void {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
}
