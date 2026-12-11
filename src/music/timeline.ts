import { BEATS_PER_BAR, barOf } from "./pitch";
import { eventId, type Instrument, type NoteEvent } from "./types";

export const FADE_MS = 400;
/** Strummed strings start within this many beats of the chord's first string. */
const STRUM_WINDOW = 0.25;

export interface FadingEvent {
  event: NoteEvent;
  since: number;
}

export interface RewriteSession {
  add(events: NoteEvent[]): void;
  /** The rewrite is whole: instruments it leaves out of the bars up to `throughBar` go quiet there. */
  commit(throughBar?: number): void;
  abort(): void;
}

const byStart = (a: NoteEvent, b: NoteEvent) => a.startBeat - b.startBeat || a.midi - b.midi;

/**
 * The single source of truth for what plays and what is drawn.
 * Time is in beats; bars are 1-based.
 */
export class Timeline {
  version = 0;
  completeThroughBar = 0;
  fading: FadingEvent[] = [];

  private events = new Map<string, NoteEvent>();
  private bars = new Map<number, Set<string>>();
  private listeners = new Set<() => void>();

  constructor(private now: () => number = () => performance.now()) {}

  add(events: NoteEvent[]): void {
    let changed = false;
    const realBars = new Set<number>();
    for (const e of events) if (!e.filler) realBars.add(barOf(e.startBeat));
    for (const bar of realBars) changed = this.removeFillers(bar) || changed;
    for (const e of events) changed = this.insert(e) || changed;
    if (changed) this.changed();
  }

  /** Events with startBeat in [fromBeat, toBeat), sorted by start. */
  window(fromBeat: number, toBeat: number): NoteEvent[] {
    if (toBeat <= fromBeat) return [];
    const out: NoteEvent[] = [];
    for (let bar = barOf(fromBeat); bar <= barOf(toBeat); bar++) {
      for (const e of this.eventsInBar(bar)) {
        if (e.startBeat >= fromBeat && e.startBeat < toBeat) out.push(e);
      }
    }
    return out.sort(byStart);
  }

  all(): NoteEvent[] {
    return [...this.events.values()].sort(byStart);
  }

  clear(): void {
    this.events.clear();
    this.bars.clear();
    this.fading = [];
    this.completeThroughBar = 0;
    this.changed();
  }

  /** `latestBar` is the highest bar the stream has started writing. */
  markStreamPosition(latestBar: number, done: boolean): void {
    const complete = done ? Infinity : latestBar - 1;
    if (complete === this.completeThroughBar) return;
    this.completeThroughBar = complete;
    this.changed();
  }

  pruneFading(nowMs: number): void {
    const kept = this.fading.filter((f) => nowMs - f.since <= FADE_MS);
    if (kept.length !== this.fading.length) this.fading = kept;
  }

  /**
   * Rewrite bars from `fromBar` on without a gap: new events are buffered per
   * (bar, instrument) and swapped in once the stream has moved past that bar
   * for that instrument, or on commit. Bars not rewritten keep playing.
   */
  beginRewrite(fromBar: number): RewriteSession {
    const buffer = new Map<string, NoteEvent[]>();
    const swapped = new Set<string>();
    const latestBar = new Map<Instrument, number>();
    let open = true;
    const keyOf = (bar: number, instrument: Instrument) => `${bar}|${instrument}`;

    const swap = (key: string) => {
      const incoming = buffer.get(key) ?? [];
      buffer.delete(key);
      swapped.add(key);
      const [barText, instrument] = key.split("|");
      const bar = Number(barText);
      const keepIds = new Set(incoming.map((e) => e.id));
      const since = this.now();
      for (const old of this.eventsInBar(bar)) {
        if (old.instrument !== instrument || keepIds.has(old.id)) continue;
        this.remove(old.id);
        if (!old.filler) this.fading.push({ event: old, since });
      }
      for (const e of incoming) this.insert(e);
      this.removeFillers(bar);
    };

    return {
      add: (events) => {
        if (!open) return;
        let changed = false;
        for (const e of events) {
          const bar = barOf(e.startBeat);
          if (bar < fromBar) continue;
          const key = keyOf(bar, e.instrument);
          if (swapped.has(key)) {
            changed = this.insert(e) || changed;
          } else {
            buffer.set(key, [...(buffer.get(key) ?? []), e]);
          }
          latestBar.set(e.instrument, Math.max(latestBar.get(e.instrument) ?? 0, bar));
        }
        for (const key of [...buffer.keys()]) {
          const [barText, instrument] = key.split("|");
          if (Number(barText) < (latestBar.get(instrument as Instrument) ?? 0)) {
            swap(key);
            changed = true;
          }
        }
        if (changed) this.changed();
      },
      commit: (throughBar = 0) => {
        if (!open) return;
        open = false;
        const rewritten = new Set([...swapped, ...buffer.keys()].map((key) => Number(key.split("|")[0])));
        for (const bar of rewritten) {
          if (bar > throughBar) continue;
          for (const { instrument } of this.eventsInBar(bar)) {
            const key = keyOf(bar, instrument);
            if (!swapped.has(key) && !buffer.has(key)) buffer.set(key, []);
          }
        }
        const keys = [...buffer.keys()];
        keys.forEach(swap);
        if (keys.length) this.changed();
      },
      abort: () => {
        open = false;
        buffer.clear();
      },
    };
  }

  /**
   * Keep the music going when the AI falls behind: if `bar` has no pitched
   * events, hold the previous bar's last chord; if it has no drums, loop the
   * previous bar's drums. Fillers vanish when real events reach the bar.
   */
  holdBar(bar: number): void {
    if (bar < 2) return;
    const current = this.eventsInBar(bar);
    const previous = this.eventsInBar(bar - 1);
    const fillers: NoteEvent[] = [];
    const shift = (e: NoteEvent, startBeat: number, lengthBeats: number): NoteEvent => ({
      ...e,
      id: eventId(e.instrument, e.midi, startBeat),
      startBeat,
      lengthBeats,
      filler: true,
    });

    if (!current.some((e) => e.instrument === "drums")) {
      for (const e of previous) {
        if (e.instrument === "drums") fillers.push(shift(e, e.startBeat + BEATS_PER_BAR, e.lengthBeats));
      }
    }
    if (!current.some((e) => e.instrument !== "drums")) {
      const guitar = previous.filter((e) => e.instrument === "guitar");
      if (guitar.length) {
        const last = Math.max(...guitar.map((e) => e.startBeat));
        const chord = guitar.filter((e) => e.startBeat > last - STRUM_WINDOW);
        const chordStart = Math.min(...chord.map((e) => e.startBeat));
        const barStart = (bar - 1) * BEATS_PER_BAR;
        for (const e of chord) {
          const offset = e.startBeat - chordStart;
          fillers.push(shift(e, barStart + offset, BEATS_PER_BAR - offset));
        }
      }
    }
    let changed = false;
    for (const f of fillers) changed = this.insert(f) || changed;
    if (changed) this.changed();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private eventsInBar(bar: number): NoteEvent[] {
    const ids = this.bars.get(bar);
    if (!ids) return [];
    return [...ids].map((id) => this.events.get(id)!);
  }

  private insert(e: NoteEvent): boolean {
    const existing = this.events.get(e.id);
    if (existing && !(existing.filler && !e.filler)) return false;
    this.events.set(e.id, e);
    const bar = barOf(e.startBeat);
    if (!this.bars.has(bar)) this.bars.set(bar, new Set());
    this.bars.get(bar)!.add(e.id);
    return true;
  }

  private remove(id: string): void {
    const e = this.events.get(id);
    if (!e) return;
    this.events.delete(id);
    this.bars.get(barOf(e.startBeat))?.delete(id);
  }

  private removeFillers(bar: number): boolean {
    let removed = false;
    for (const e of this.eventsInBar(bar)) {
      if (e.filler) {
        this.remove(e.id);
        removed = true;
      }
    }
    return removed;
  }

  private changed(): void {
    this.version++;
    for (const fn of this.listeners) fn();
  }
}
