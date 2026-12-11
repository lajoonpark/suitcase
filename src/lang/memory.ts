import { pitchClass, scaleSteps } from "@/music/scale";
import type { SongHeader } from "@/music/types";
import { modelFor } from "./form";

/** What the model sees in full it copies, so that is what the next bars join on to, and the bars they are meant to go like. */
const FULL_BARS = 2;
/** An ending looks back at the hook. */
const HOOK_BARS = [1, 2];
const SUMMARY_BARS = 8;
const MAX_CHARS = 12_000;

const LETTERS = "CDEFGAB";

/** The plain chords of a key: D minor gives Dm, F, Gm, Am, Bb, C (not the diminished one). Empty when we don't know the scale. */
function chordsOf(key: string, scale: string): string[] {
  const steps = scaleSteps(scale);
  const tonic = pitchClass(key);
  if (!steps || tonic === null) return [];
  const step = (i: number) => steps[i % 7] + 12 * Math.floor(i / 7);
  return Array.from({ length: 7 }, (_, i) => {
    const letter = LETTERS[(LETTERS.indexOf(key[0]) + i) % 7];
    const root = ["", "#", "b"].map((sign) => letter + sign).find((name) => pitchClass(name) === (tonic + step(i)) % 12);
    if (!root || step(i + 4) - step(i) === 6) return "";
    return root + (step(i + 2) - step(i) === 4 ? "" : "m");
  }).filter(Boolean);
}

/** Dm and Dm7 are the same chord for our purposes; A7 and Am are not. */
function chordColour(symbol: string): string {
  const [, root = "", quality = ""] = /^([A-G][#b]?)(.*)$/.exec(symbol) ?? [];
  return `${pitchClass(root)}${/^m(?!aj)/.test(quality) ? "m" : ""}`;
}

const symbols = (lines: string[]) => lines.flatMap((l) => /^Chord\("([^"]+)"/.exec(l)?.[1] ?? []);
const isDrums = (line: string) => line.startsWith("DrumPattern");

/**
 * What the model is told about the song so far: the bars the next ones go like
 * and the last two, in full, and the older ones only as chords. `written` holds
 * the OpenUI Lang lines of every bar.
 */
export function songMemory(header: SongHeader, written: Map<number, string[]>, fromBar: number, toBar = fromBar, ending = false): string {
  const lines = (bar: number) => written.get(bar) ?? [];
  const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  /** The beat that is on in this bar, even when it began earlier. */
  const running = (bar: number) => range(1, bar).reverse().flatMap((b) => lines(b).filter(isDrums).slice(0, 1))[0];
  /** These bars in full, with the beat that is on when they start. */
  const inFull = (bars: number[]) => {
    const all = bars.flatMap(lines);
    const beat = bars.length ? running(bars[0]) : undefined;
    return beat && !lines(bars[0]).some(isDrums) ? [beat, ...all] : all;
  };
  const recent = range(Math.max(1, fromBar - SUMMARY_BARS), fromBar - 1);
  const summary = recent.map((bar) => `${bar} ${symbols(lines(bar)).join(" ") || "-"}`).join(" | ");

  const wanted = range(fromBar, toBar);
  const models = (ending ? HOOK_BARS : wanted.flatMap((bar) => modelFor(bar) ?? [])).filter((bar) => bar < fromBar && lines(bar).length);
  const beginsNew = !ending && wanted.some((bar) => modelFor(bar) === null);
  const heard = new Set(recent.flatMap((bar) => symbols(lines(bar))).map(chordColour));
  const rested = beginsNew ? chordsOf(header.key, header.scale).filter((chord) => !heard.has(chordColour(chord))) : [];

  const last = inFull(range(Math.max(1, fromBar - FULL_BARS), fromBar - 1));

  const head = [
    `Song: ${JSON.stringify(header.title)}, ${header.bpm} BPM, ${header.key} ${header.scale}`,
    `Chords just played, by bar: ${summary}`,
    ...(rested.length ? [`Chords of the key that have had a rest: ${rested.join(", ")}`] : []),
  ].join("\n");
  let room = MAX_CHARS - head.length;
  const block = (title: string, all: string[], keepEnd: boolean) => {
    room -= title.length + 3;
    const kept: string[] = [];
    for (const line of keepEnd ? all.toReversed() : all) {
      if ((room -= line.length + 1) < 0) break;
      kept.push(line);
    }
    return kept.length ? `\n\n${title}\n${(keepEnd ? kept.reverse() : kept).join("\n")}` : "";
  };
  const end = block("The last bars, to join on to:", last, true);
  return head + block(ending ? "The hook of the song:" : "The bars to bring back:", inFull(models), false) + end;
}
