import { expandChord, expandNote } from "@/music/expand";
import type { ParsedProgram } from "./parse";

/** One OpenUI Lang call. Arguments left out at the end are not written. */
export function call(name: string, args: unknown[]): string {
  const given = args.slice(0, args.findLastIndex((a) => a !== undefined && a !== null) + 1);
  return `${name}(${given.map((a) => JSON.stringify(a ?? null)).join(", ")})`;
}

/**
 * The playable parts of bars `fromBar`..`toBar` as clean OpenUI Lang, one call
 * per line, grouped by bar. This is how the model is shown what it wrote
 * before, whatever shape it wrote it in.
 */
export function formatBars(p: ParsedProgram, fromBar: number, toBar: number): Map<number, string[]> {
  const bars = new Map<number, string[]>();
  for (let bar = fromBar; bar <= toBar; bar++) bars.set(bar, []);
  for (const d of p.drums) {
    bars.get(d.fromBar)?.push(call("DrumPattern", [d.fromBar, Math.min(d.repeat, toBar - d.fromBar + 1), d.kick, d.snare, d.hat]));
  }
  for (const c of p.chords) {
    if (expandChord(c).length) bars.get(c.bar)?.push(call("Chord", [c.symbol, c.bar, c.beat, c.length, c.strum]));
  }
  for (const n of p.notes) {
    if (expandNote(n)) bars.get(n.bar)?.push(call("Note", [n.instrument, n.pitch, n.bar, n.beat, n.length, n.velocity]));
  }
  return bars;
}
