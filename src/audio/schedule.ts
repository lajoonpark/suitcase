import { BEATS_PER_BAR, barOf } from "@/music/pitch";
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

/** The band starts holding on this long before a bar that isn't written yet. */
const HOLD_LEAD_SEC = 0.6;

/**
 * The bar the band has to fill itself because it is about to start and the AI
 * hasn't written it, or null. Until the last moment it may still arrive.
 */
export function barToHold(beat: number, secPerBeat: number, completeThroughBar: number): number | null {
  const next = barOf(beat) + 1;
  if (next < 2 || next <= completeThroughBar) return null;
  const secondsLeft = ((next - 1) * BEATS_PER_BAR - beat) * secPerBeat;
  return secondsLeft <= HOLD_LEAD_SEC ? next : null;
}
