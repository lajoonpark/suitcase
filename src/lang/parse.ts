import { createStreamingParser, type ElementNode } from "@openuidev/react-lang";
import { SOUND_NAMES, type Sound } from "@/band/sounds";
import { parseLevers } from "@/levers/levers";
import { tuner } from "@/music/tune";
import type { KnobSpec, SongHeader } from "@/music/types";
import { library, type ChordProps, type DrumPatternProps, type NoteProps } from "./library";

export interface ParsedProgram {
  header: SongHeader | null;
  /** Who plays, in writing order. */
  players: Sound[];
  knobs: KnobSpec[];
  drums: DrumPatternProps[];
  chords: ChordProps[];
  notes: NoteProps[];
  errors: string[];
  /** How far the music is written: the bar of the last chord or note (1 while there are only drums, 0 before any parts). */
  lastPartBar: number;
}

const schema = library.toJSONSchema();
const DEFAULT_BARS = 8;

function isElement(value: unknown): value is ElementNode {
  return typeof value === "object" && value !== null && (value as ElementNode).type === "element";
}

function elements(value: unknown): ElementNode[] {
  return Array.isArray(value) ? value.filter(isElement) : [];
}

function toHeader(props: Record<string, unknown>): SongHeader | null {
  const { title, bpm, key, scale, bars } = props;
  if (typeof title !== "string" || typeof bpm !== "number" || !(bpm > 0)) return null;
  return {
    title,
    bpm,
    key: typeof key === "string" ? key : "C",
    scale: typeof scale === "string" ? scale : "major",
    bars: typeof bars === "number" && bars > 0 ? Math.round(bars) : DEFAULT_BARS,
  };
}

const MAX_LABEL_CHARS = 80;

function toKnob(node: ElementNode): KnobSpec | null {
  const { label, levers, value } = node.props;
  if (typeof label !== "string") return null;
  const trimmed = label.slice(0, MAX_LABEL_CHARS);
  const pulls = parseLevers(typeof levers === "string" ? levers : "");
  if (node.typeName === "Toggle") {
    return { kind: "toggle", label: trimmed, value: value === true ? 1 : 0, levers: pulls };
  }
  const v = typeof value === "number" && Number.isFinite(value) ? value : 50;
  return { kind: "knob", label: trimmed, value: Math.min(100, Math.max(0, v)), levers: pulls };
}

/** A part on its own: its arguments are plain values, so it holds no brackets outside its strings. */
const PART_CALL = /\b(?:DrumPattern|Chord|Note)\((?:"[^"\n]*"|[^()"])*\)/g;

/**
 * The song's parts in writing order, wherever they were written. Models do not
 * always keep them in the one array asked for (they open an array per bar, nest
 * them, or close the song and carry on underneath), and OpenUI drops whatever
 * is not where the schema wants it. So the parts are gathered into one plain
 * array first, and OpenUI checks each of them as usual.
 */
function gatherParts(text: string): { parts: ElementNode[]; errors: string[] } {
  const calls = text.match(PART_CALL);
  if (!calls) return { parts: [], errors: [] };
  const source = `root = Song("", 1, "C", "major", 1, [], [\n${calls.join(",\n")}\n])\n`;
  const { root, meta } = createStreamingParser(schema, "Song").set(source, true);
  return { parts: elements(root?.props.parts), errors: meta.errors.map((e) => `${e.component}${e.path}: ${e.message}`) };
}

/**
 * Parse (possibly still-streaming) OpenUI Lang into the song's pieces.
 * While streaming, only complete lines are considered, so a half-written
 * component never reaches the timeline. Never throws.
 */
export function parseProgram(text: string, complete: boolean): ParsedProgram {
  const result: ParsedProgram = { header: null, players: [], knobs: [], drums: [], chords: [], notes: [], errors: [], lastPartBar: 0 };
  const usable = complete ? text : text.slice(0, text.lastIndexOf("\n") + 1);
  if (!usable.trim()) return result;

  let root: ElementNode | null;
  let parts: ElementNode[];
  try {
    root = createStreamingParser(schema, "Song").set(usable, complete).root;
    const gathered = gatherParts(usable);
    parts = gathered.parts;
    result.errors = gathered.errors;
  } catch (err) {
    result.errors.push(`parse failed: ${err instanceof Error ? err.message : String(err)}`);
    return result;
  }
  if (!root || root.typeName !== "Song") return result;

  result.header = toHeader(root.props);
  for (const node of elements(root.props.knobs)) {
    if (node.typeName === "Player") {
      const sound = SOUND_NAMES.find((s) => s === node.props.sound);
      if (sound) result.players.push(sound);
      continue;
    }
    const knob = toKnob(node);
    if (knob) result.knobs.push(knob);
  }
  const tune = tuner(result.header?.key ?? "", result.header?.scale ?? "");
  for (const node of parts) {
    if (node.typeName === "DrumPattern") {
      result.drums.push(node.props as DrumPatternProps);
      // Drums are written ahead for many bars, so they say nothing about how far the music is.
      result.lastPartBar ||= 1;
    } else if (node.typeName === "Chord") {
      result.chords.push(node.props as ChordProps);
      tune.chord(node.props as ChordProps);
      result.lastPartBar = (node.props as ChordProps).bar;
    } else if (node.typeName === "Note") {
      result.notes.push(tune.note(node.props as NoteProps));
      result.lastPartBar = (node.props as NoteProps).bar;
    }
  }
  return result;
}

/**
 * How far the stream has got: the bar of the last part written. The prompt
 * asks for bar-by-bar order, so every bar before this one is finished. If the
 * model jumps back (say, bass from bar 1 after all the chords), the position
 * drops back with it rather than claiming bars whose parts are still missing.
 */
export function streamBar(p: ParsedProgram): number {
  const bar = p.lastPartBar;
  return Number.isFinite(bar) && bar > 0 ? Math.floor(bar) : 0;
}
