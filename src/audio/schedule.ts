import type { NoteEvent } from "@/music/types";

/** Events starting in [fromBeat, toBeat) that have not been scheduled yet. */
export function selectDue(events: NoteEvent[], fromBeat: number, toBeat: number, scheduled: Set<string>): NoteEvent[] {
  return events.filter((e) => e.startBeat >= fromBeat && e.startBeat < toBeat && !scheduled.has(e.id));
}
