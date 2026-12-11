import { z } from "zod/v4";
import type { BandNotes } from "@/band/bandStore";
import type { Trims } from "@/levers/levers";
import { INSTRUMENTS, LEVERS, MAX_VOLUME, type Instrument, type Lever, type Volumes } from "@/music/types";

// The server reads this file too, so it stays clear of the parser: that brings
// the React component library with it. readTape() is in read.ts.

export const MAX_PROGRAM_CHARS = 200_000;
const MAX_TITLE_CHARS = 80;

/** A song anyone can play: what was played, what it was asked for with, and how the desk stood. */
export interface SharedTape {
  v: 1;
  prompt: string;
  /** The last thing the listener told the band. */
  direction?: string;
  /** The whole song as OpenUI Lang. */
  program: string;
  desk: { trims: Trims; out: readonly Instrument[]; notes: BandNotes; volumes: Volumes };
}

/** A tape on this visitor's shelf. */
export interface Tape extends SharedTape {
  id: string;
  savedAt: number;
  /** The link made for it, and the song as it was then. */
  link?: { id: string; program: string };
}

const perLever = (each: z.ZodNumber) => z.strictObject(Object.fromEntries(LEVERS.map((l) => [l, each])) as Record<Lever, z.ZodNumber>);
const perPlayer = (each: z.ZodNumber) => z.strictObject(Object.fromEntries(INSTRUMENTS.map((i) => [i, each])) as Record<Instrument, z.ZodNumber>);
const words = z.string().trim().min(1).max(300);
const program = z.string().max(MAX_PROGRAM_CHARS).startsWith("root = Song(");

/** Shared tapes come from strangers: anything that isn't expected is refused. */
export const sharedTapeSchema: z.ZodType<SharedTape> = z.strictObject({
  v: z.literal(1),
  prompt: words,
  direction: words.optional(),
  program,
  desk: z.strictObject({
    trims: perLever(z.number().min(-2).max(2)),
    out: z.array(z.enum(INSTRUMENTS as [Instrument, ...Instrument[]])).max(INSTRUMENTS.length),
    notes: z.partialRecord(z.enum(INSTRUMENTS as [Instrument, ...Instrument[]]), z.enum(["busier", "simpler"])),
    volumes: perPlayer(z.number().min(0).max(MAX_VOLUME)),
  }),
});

const shelfPart = z.object({
  id: z.string().min(1),
  savedAt: z.number(),
  link: z.object({ id: z.string(), program }).optional(),
});

/** A tape from this browser's storage, or null when it is spoiled. */
export function storedTape(value: unknown): Tape | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, savedAt, link, ...shared } = value as Record<string, unknown>;
  const own = shelfPart.safeParse({ id, savedAt, link });
  const song = sharedTapeSchema.safeParse(shared);
  return own.success && song.success ? { ...song.data, ...own.data } : null;
}

/** Just the part that may leave this browser. */
export const toShared = ({ v, prompt, direction, program, desk }: SharedTape): SharedTape => ({ v, prompt, ...(direction && { direction }), program, desk });

/** The song's title, straight from the text. */
export function tapeTitle(program: string): string {
  const quoted = /^root = Song\(\s*("(?:[^"\\]|\\.)*")/.exec(program)?.[1];
  try {
    return (JSON.parse(quoted ?? '""') as string).trim().slice(0, MAX_TITLE_CHARS) || "Untitled";
  } catch {
    return "Untitled";
  }
}

/** "A minor, 70 BPM, 24 bars", straight from the text. Empty when it can't be made out. */
export function tapeFacts(program: string): string {
  const [, bpm, key, scale, bars] = /^root = Song\(\s*"(?:[^"\\]|\\.)*", ([\d.]+), "([A-G][#b]?)", "([a-z ]+)", (\d+)/.exec(program) ?? [];
  return bars ? `${key} ${scale}, ${Math.round(Number(bpm))} BPM, ${bars} bars` : "";
}

/** randomUUID would do, but browsers only have it on https. */
export function newTapeId(): string {
  return [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
