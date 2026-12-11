import { castFrom, type Cast } from "@/band/sounds";
import { formatBars } from "@/lang/format";
import type { ChordProps } from "@/lang/library";
import { parseProgram } from "@/lang/parse";
import { expandAll } from "@/music/expand";
import { barOf } from "@/music/pitch";
import type { KnobSpec, NoteEvent, SongHeader } from "@/music/types";
import { tapeTitle, type SharedTape } from "./tape";

/** Over an hour at any tempo. What a tape claims past this is not played. */
const MAX_BARS = 2000;
const MAX_KNOBS = 8;
/** One for every 16th note. Writing a song down compares its chords with each other, so thousands in one bar would freeze the page. */
const MAX_CHORDS_PER_BAR = 16;
const MAX_LABEL_CHARS = 80;
const MAX_NAME_CHARS = 16;

export interface OpenTape {
  header: SongHeader;
  cast: Cast;
  knobs: KnobSpec[];
  events: NoteEvent[];
  /** Every bar as OpenUI Lang lines, for the AI to carry on from. */
  written: Map<number, string[]>;
}

function withinReason(chords: ChordProps[]): ChordProps[] {
  const inBar = new Map<number, number>();
  return chords.filter(({ bar }) => {
    const nth = (inBar.get(bar) ?? 0) + 1;
    inBar.set(bar, nth);
    return nth <= MAX_CHORDS_PER_BAR;
  });
}

/** A tape back into a song, read the way the AI's answers are. Null when there is nothing to play. Tapes can come from strangers, so sizes are kept within reason. */
export function readTape(tape: SharedTape): OpenTape | null {
  const program = parseProgram(tape.program, true);
  if (!program.header) return null;
  program.chords = withinReason(program.chords);
  const maxBar = Math.min(Math.max(0, Math.floor(program.header.bars)), MAX_BARS);
  const events = expandAll(program).filter((e) => barOf(e.startBeat) <= maxBar);
  if (!events.length) return null;
  const lastBar = events.reduce((last, e) => Math.max(last, barOf(e.startBeat + e.lengthBeats - 0.01)), 1);
  const bars = Math.min(maxBar, lastBar);
  const added = new Set((tape.desk.added ?? []).map((label) => label.trim().toLowerCase()));
  return {
    header: {
      title: tapeTitle(tape.program),
      bpm: Math.min(300, Math.max(30, program.header.bpm)),
      key: program.header.key.slice(0, MAX_NAME_CHARS),
      scale: program.header.scale.slice(0, MAX_NAME_CHARS),
      bars,
    },
    cast: castFrom(program.players),
    knobs: program.knobs.slice(0, MAX_KNOBS).map((k, i) => {
      const label = k.label.slice(0, MAX_LABEL_CHARS);
      const tempoRest = tape.desk.tempoRests?.[i];
      return {
        ...k,
        label,
        ...(added.has(label.trim().toLowerCase()) && { added: true }),
        ...(typeof tempoRest === "number" && { tempoRest }),
      };
    }),
    events,
    written: formatBars(program, 1, bars),
  };
}
