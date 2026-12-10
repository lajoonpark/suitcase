import type { NoteEvent } from "@/music/types";

/** Events starting in [fromBeat, toBeat) that have not been scheduled yet. */
export function selectDue(events: NoteEvent[], fromBeat: number, toBeat: number, scheduled: Set<string>): NoteEvent[] {
  return events.filter((e) => e.startBeat >= fromBeat && e.startBeat < toBeat && !scheduled.has(e.id));
}

/** A late note is still worth playing if at least this many beats of it remain. */
const MIN_REMAINING_BEATS = 0.1;

/**
 * Pitched notes that arrived after their start but are still sounding at
 * `beat` (the AI fell slightly behind). They are played for what remains.
 */
export function selectLate(events: NoteEvent[], beat: number, scheduled: Set<string>): NoteEvent[] {
  return events.filter(
    (e) =>
      e.instrument !== "drums" &&
      !scheduled.has(e.id) &&
      e.startBeat < beat &&
      e.startBeat + e.lengthBeats - beat >= MIN_REMAINING_BEATS,
  );
}
