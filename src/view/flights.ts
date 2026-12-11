import type { Instrument, NoteEvent } from "@/music/types";

/** How long a note is in the air, from its instrument to its place on the glass. */
export const FLIGHT_MS = 900;
/** Notes thrown by one instrument leave at least this far apart. */
const GAP_MS = 45;
/** A note is down this long before it sounds... */
const SETTLE_MS = 100;
/** ...and if that leaves less time in the air than this, it isn't thrown at all. */
const MIN_FLIGHT_MS = 150;
/** Notes are thrown to a place this far up the glass (fractions of its height). */
const THROW_LOW = 0.76;
const THROW_HIGH = 0.9;
/** The clock going back by more than this many beats means the song was started again. */
const REWIND_BEATS = 0.5;

interface Flight {
  takeoff: number;
  landing: number;
}

const LANDED: Flight = { takeoff: -Infinity, landing: -Infinity };

/** A steady 0..1 per note, so neighbours are not thrown to the same height. */
function scatter(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return (h % 97) / 96;
}

/**
 * When each note leaves its instrument and when it lands on the glass. A note
 * is thrown only once the AI has written it, so what flies in is what was just
 * composed. Feed it the notes in view once per frame.
 */
export class Flights {
  private flights = new Map<string, Flight>();
  private lastTakeoff = new Map<Instrument, number>();
  private lastBeat = -Infinity;

  update(events: NoteEvent[], nowBeat: number, beatsVisible: number, secPerBeat: number, wallMs: number): void {
    if (nowBeat < this.lastBeat - REWIND_BEATS) {
      this.flights.clear();
      this.lastTakeoff.clear();
    }
    this.lastBeat = nowBeat;

    // Only what is still in view is kept, so a note that is taken out and written again is thrown again.
    const kept = new Map<string, Flight>();
    for (const e of events) {
      const flight = this.flights.get(e.id) ?? this.launch(e, nowBeat, beatsVisible, secPerBeat, wallMs);
      if (flight) kept.set(e.id, flight);
    }
    this.flights = kept;
  }

  /** 0 while the note is still with its instrument, 1 once it is on the glass. */
  progress(id: string, wallMs: number): number {
    const flight = this.flights.get(id);
    if (!flight) return 0;
    if (wallMs >= flight.landing) return 1;
    return Math.max(0, (wallMs - flight.takeoff) / (flight.landing - flight.takeoff));
  }

  private launch(e: NoteEvent, nowBeat: number, beatsVisible: number, secPerBeat: number, wallMs: number): Flight | null {
    if (e.filler) return LANDED;
    const beatsAway = e.startBeat - nowBeat;
    if (beatsAway > beatsVisible * (THROW_LOW + (THROW_HIGH - THROW_LOW) * scatter(e.id))) return null;

    const deadline = wallMs + beatsAway * secPerBeat * 1000 - SETTLE_MS;
    const queued = Math.max(wallMs, (this.lastTakeoff.get(e.instrument) ?? -Infinity) + GAP_MS);
    // No time to queue: leave now, next to the one before it.
    const takeoff = queued + MIN_FLIGHT_MS <= deadline ? queued : wallMs;
    if (takeoff + MIN_FLIGHT_MS > deadline) return LANDED;
    this.lastTakeoff.set(e.instrument, Math.max(takeoff, this.lastTakeoff.get(e.instrument) ?? -Infinity));
    return { takeoff, landing: Math.min(takeoff + FLIGHT_MS, deadline) };
  }
}
