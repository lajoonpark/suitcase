import { pitchToMidi } from "@/music/pitch";
import type { SongHeader } from "@/music/types";
import { partAt } from "./form";

/** What the model sees in full it copies, so that is only what the next bar has to join on to. */
const FULL_BARS = 2;
const OPENING_BARS = 4;
const SUMMARY_BARS = 8;
const MAX_CHARS = 12_000;

const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
const MODES = ["major", "dorian", "phrygian", "lydian", "mixolydian", "minor", "locrian"];
const LETTERS = "CDEFGAB";

const pitchClass = (name: string): number | null => {
  const midi = pitchToMidi(`${name}4`);
  return midi === null ? null : midi % 12;
};

/** The plain chords of a key: D minor gives Dm, F, Gm, Am, Bb, C (not the diminished one). Empty when we don't know the scale. */
function chordsOf(key: string, scale: string): string[] {
  const mode = MODES.indexOf(scale.trim().toLowerCase().replace("ionian", "major").replace("aeolian", "minor"));
  const tonic = pitchClass(key);
  if (mode < 0 || tonic === null) return [];
  const step = (i: number) => MAJOR_STEPS[(mode + i) % 7] + 12 * Math.floor((mode + i) / 7) - MAJOR_STEPS[mode];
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
const tune = (lines: string[]) => lines.flatMap((l) => /^Note\("piano", "([^"]+)"/.exec(l)?.[1] ?? []);

/**
 * What the model is told about the song so far: the last bars in full, the
 * older ones only as chords and tune, and the opening when it is due back.
 * `written` holds the OpenUI Lang lines of every bar.
 */
export function songMemory(header: SongHeader, written: Map<number, string[]>, fromBar: number, toBar = fromBar): string {
  const lines = (bar: number) => written.get(bar) ?? [];
  const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  const recent = range(Math.max(1, fromBar - SUMMARY_BARS), fromBar - 1);
  const summary = (pick: (lines: string[]) => string[]) => recent.map((bar) => `${bar} ${pick(lines(bar)).join(" ") || "-"}`).join(" | ");

  const heard = new Set(recent.flatMap((bar) => symbols(lines(bar))).map(chordColour));
  const rested = chordsOf(header.key, header.scale).filter((chord) => !heard.has(chordColour(chord)));

  const firstFull = Math.max(1, fromBar - FULL_BARS);
  const running = range(1, firstFull - 1).reverse().flatMap((bar) => lines(bar).filter((l) => l.startsWith("DrumPattern")))[0];
  const last = range(firstFull, fromBar - 1).flatMap(lines);
  if (running && !last.some((l) => l.startsWith("DrumPattern"))) last.unshift(running);

  const bringsBack = partAt(fromBar) === "return" || partAt(toBar) === "return";
  const opening = bringsBack ? range(1, Math.min(OPENING_BARS, firstFull - 1)).flatMap(lines) : [];

  const head = [
    `Song: ${JSON.stringify(header.title)}, ${header.bpm} BPM, ${header.key} ${header.scale}`,
    `Chords just played, by bar: ${summary(symbols)}`,
    `Tune just played, by bar: ${summary(tune)}`,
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
  return head + block("The opening idea:", opening, false) + end;
}
