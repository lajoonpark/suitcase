import { playersOf, type Cast } from "@/band/sounds";
import { call } from "@/lang/format";
import type { ChordProps } from "@/lang/library";
import { formatLevers } from "@/levers/levers";
import { CHORD_INTERVALS, DRUM_MIDI, expandChord } from "@/music/expand";
import { barOf, midiToPitch, toStartBeat } from "@/music/pitch";
import type { KnobSpec, NoteEvent, SongHeader } from "@/music/types";

const STEPS_PER_BAR = 16;
/** The most bars one DrumPattern may repeat. */
const MAX_REPEAT = 64;
/** Consecutive notes this close together (beats) can be strings of one strum (STRUM_STEP is 0.03). */
const STRUM_GAP = 0.05;
const QUALITIES = Object.keys(CHORD_INTERVALS);

const round4 = (x: number) => Math.round(x * 10000) / 10000;
/** 1-based beat in its bar. Rounding must not push it into the next one. */
const beatOf = (startBeat: number) => Math.min(4.9999, round4(startBeat - toStartBeat(barOf(startBeat), 1) + 1));
const byStart = (a: NoteEvent, b: NoteEvent) => a.startBeat - b.startBeat || a.midi - b.midi;

/** One line of 16 steps for each drum, per bar. Bars in a row that are the same become one pattern. */
function drumLines(events: NoteEvent[]): [bar: number, line: string][] {
  const lanes = [DRUM_MIDI.kick, DRUM_MIDI.snare, DRUM_MIDI.hat];
  const bars = new Map<number, string[][]>();
  for (const e of events) {
    const lane = lanes.findIndex((midi) => midi === e.midi);
    if (lane < 0) continue;
    const bar = barOf(e.startBeat);
    if (!bars.has(bar)) bars.set(bar, lanes.map(() => Array<string>(STEPS_PER_BAR).fill(".")));
    bars.get(bar)![lane][Math.round((e.startBeat - toStartBeat(bar, 1)) * 4)] = e.velocity >= 1 ? "X" : "x";
  }
  const runs: { from: number; repeat: number; steps: string[] }[] = [];
  for (const [bar, grid] of [...bars].sort(([a], [b]) => a - b)) {
    const steps = grid.map((lane) => lane.join(""));
    const last = runs.at(-1);
    if (last && last.from + last.repeat === bar && last.repeat < MAX_REPEAT && last.steps.join() === steps.join()) last.repeat++;
    else runs.push({ from: bar, repeat: 1, steps });
  }
  return runs.map(({ from, repeat, steps }) => [from, call("DrumPattern", [from, repeat, ...steps])]);
}

const place = (e: Pick<NoteEvent, "midi" | "startBeat">) => `${e.midi}@${e.startBeat.toFixed(3)}`;

const lowestKeys = new Map<string, number>();
/** The key a chord starts on, strummed or not. Looking for it first spares trying most chords that can't fit. */
function lowestKey(symbol: string): number {
  if (!lowestKeys.has(symbol)) lowestKeys.set(symbol, expandChord({ symbol, bar: 1, beat: 1, length: 1 })[0].midi);
  return lowestKeys.get(symbol)!;
}

/**
 * The chords these guitar notes came from. Any of its notes can be a chord's
 * root, so every note is tried as the root of every quality, from every moment
 * one of them starts, and a chord fits when all it would sound is there.
 */
function chordsIn(group: NoteEvent[]): ChordProps[] {
  const there = new Map(group.map((e) => [place(e), e]));
  const pitches = new Set(group.map((e) => e.midi % 12));
  const starts = [...new Set(group.map((e) => e.startBeat))];
  const symbols = [...pitches].flatMap((root) =>
    QUALITIES.filter((quality) => CHORD_INTERVALS[quality].every((i) => pitches.has((root + i) % 12))).map(
      (quality) => midiToPitch(root).replace(/-?\d+$/, "") + quality,
    ),
  );
  const fits = symbols.flatMap((symbol) =>
    starts.filter((startBeat) => there.has(place({ midi: lowestKey(symbol), startBeat }))).flatMap((startBeat) =>
      [true, false].flatMap((strum) => {
        const chord: ChordProps = { symbol, bar: barOf(startBeat), beat: beatOf(startBeat), length: 1, strum };
        const notes = expandChord(chord).map(place);
        if (!notes.length || !notes.every((n) => there.has(n))) return [];
        // A note two chords share is as long as the first of them made it, so any of the notes can tell this chord's length.
        const lengths = new Set(notes.map((n) => round4(there.get(n)!.lengthBeats + there.get(n)!.startBeat - startBeat)));
        return [...lengths].map((length) => {
          const exact = expandChord({ ...chord, length }).filter((n) => Math.abs(there.get(place(n))!.lengthBeats - n.lengthBeats) < 0.001);
          return { chord: { ...chord, length }, all: notes, exact: exact.map(place) };
        });
      }),
    ),
  );
  const chords: typeof fits = [];
  const left = new Set(there.keys());
  while (left.size) {
    const news = (notes: string[]) => notes.filter((n) => left.has(n)).length;
    const best = fits.reduce<(typeof fits)[number] | null>((a, b) => {
      const gain = news(b.exact) - (a ? news(a.exact) : 0);
      return gain > 0 || (a && gain === 0 && b.exact.length === b.all.length && a.exact.length < a.all.length) ? b : a;
    }, null);
    if (!best) break;
    chords.push(best);
    for (const n of best.all) left.delete(n);
  }
  // The first chord to write a note settles its length: the ones that have theirs right go first.
  const wrong = ({ all, exact }: (typeof fits)[number]) => all.length - exact.length;
  return chords.sort((a, b) => wrong(a) - wrong(b)).map(({ chord }) => chord);
}

function chordLines(events: NoteEvent[]): [bar: number, line: string][] {
  const groups: NoteEvent[][] = [];
  for (const e of events) {
    const group = groups.at(-1);
    if (group && e.startBeat - group.at(-1)!.startBeat < STRUM_GAP) group.push(e);
    else groups.push([e]);
  }
  return groups.flatMap(chordsIn).map((c) => [c.bar, call("Chord", [c.symbol, c.bar, c.beat, c.length, c.strum])]);
}

const noteLine = (e: NoteEvent): [bar: number, line: string] => [
  barOf(e.startBeat),
  call("Note", [e.instrument, midiToPitch(e.midi), barOf(e.startBeat), beatOf(e.startBeat), round4(e.lengthBeats), round4(e.velocity)]),
];

const knobLine = ({ kind, label, value, levers }: KnobSpec) =>
  call(kind === "toggle" ? "Toggle" : "Knob", [label, formatLevers(levers), kind === "toggle" ? value === 1 : value]);

/**
 * A whole song as one OpenUI Lang program, from what was really played. Reading
 * it back gives the same notes. Pass no events for just the header, the band
 * and the controls.
 */
export function songProgram(header: SongHeader, cast: Cast, knobs: KnobSpec[], events: NoteEvent[]): string {
  const played = events.filter((e) => !e.filler).sort(byStart);
  const of = (instrument: NoteEvent["instrument"]) => played.filter((e) => e.instrument === instrument);
  const lines = [...drumLines(of("drums")), ...chordLines(of("guitar")), ...of("bass").map(noteLine), ...of("piano").map(noteLine)];
  const parts = lines.sort(([a], [b]) => a - b).map(([, line]) => line); // a stable sort: within a bar the order stays
  const opening = [header.title, header.bpm, header.key, header.scale, header.bars].map((x) => JSON.stringify(x)).join(", ");
  const controls = [...playersOf(cast).map((sound) => call("Player", [sound])), ...knobs.map(knobLine)];
  return `root = Song(${opening}, [\n${controls.join(",\n")}\n], [\n${parts.join(",\n")}\n])\n`;
}
