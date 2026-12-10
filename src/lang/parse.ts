import { createStreamingParser, type ElementNode } from "@openuidev/react-lang";
import { parseLevers } from "@/levers/levers";
import type { KnobSpec, SongHeader } from "@/music/types";
import { library, type ChordProps, type DrumPatternProps, type NoteProps } from "./library";

export interface ParsedProgram {
  header: SongHeader | null;
  knobs: KnobSpec[];
  drums: DrumPatternProps[];
  chords: ChordProps[];
  notes: NoteProps[];
  errors: string[];
  /** The bar of the last part statement in the stream (0 before any parts). */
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

function toKnob(node: ElementNode): KnobSpec | null {
  const { label, levers, value } = node.props;
  if (typeof label !== "string") return null;
  const pulls = parseLevers(typeof levers === "string" ? levers : "");
  if (node.typeName === "Toggle") {
    return { kind: "toggle", label, value: value === true ? 1 : 0, levers: pulls };
  }
  const v = typeof value === "number" && Number.isFinite(value) ? value : 50;
  return { kind: "knob", label, value: Math.min(100, Math.max(0, v)), levers: pulls };
}

/**
 * Parse (possibly still-streaming) OpenUI Lang into the song's pieces.
 * While streaming, only complete lines are considered, so a half-written
 * component never reaches the timeline. Never throws.
 */
export function parseProgram(text: string, complete: boolean): ParsedProgram {
  const result: ParsedProgram = { header: null, knobs: [], drums: [], chords: [], notes: [], errors: [], lastPartBar: 0 };
  const usable = complete ? text : text.slice(0, text.lastIndexOf("\n") + 1);
  if (!usable.trim()) return result;

  let root: ElementNode | null;
  try {
    const parsed = createStreamingParser(schema, "Song").set(usable, complete);
    root = parsed.root;
    result.errors = parsed.meta.errors.map((e) => `${e.component}${e.path}: ${e.message}`);
  } catch (err) {
    result.errors.push(`parse failed: ${err instanceof Error ? err.message : String(err)}`);
    return result;
  }
  if (!root || root.typeName !== "Song") return result;

  result.header = toHeader(root.props);
  for (const node of elements(root.props.knobs)) {
    const knob = toKnob(node);
    if (knob) result.knobs.push(knob);
  }
  for (const node of elements(root.props.parts)) {
    if (node.typeName === "DrumPattern") {
      result.drums.push(node.props as DrumPatternProps);
      result.lastPartBar = (node.props as DrumPatternProps).fromBar;
    } else if (node.typeName === "Chord") {
      result.chords.push(node.props as ChordProps);
      result.lastPartBar = (node.props as ChordProps).bar;
    } else if (node.typeName === "Note") {
      result.notes.push(node.props as NoteProps);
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
