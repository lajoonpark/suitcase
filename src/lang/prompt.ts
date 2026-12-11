import { generateSystemPrompt, type LibrarySpec } from "@openuidev/lang-core";
import { z } from "zod/v4";
import { chairOf, CHAIR_NAMES, SOUND_NAMES } from "@/band/sounds";
import type { ChatMessage } from "@/server/openrouter";
import { planFor } from "./form";
import spec from "./openui.spec.json";

/** Opening a song, writing its next bars while it plays, or bringing it to a close. */
export type ComposeMode = "new" | "next" | "ending";

/** The opening request writes this many bars; the rest is written while they play. */
export const OPENING_BARS = 2;
const MAX_BAR = 100_000;
/** The most bars one request may ask for. */
export const MAX_SECTION_BARS = 4;

const requestShape = z.object({
  mode: z.enum(["new", "next", "ending"]),
  prompt: z.string().trim().min(1).max(300),
  /** What the listener last told the band while the song was playing. */
  direction: z.string().trim().min(1).max(300).optional(),
  /** The direction has not been answered yet: this answer may change the desk and the band. */
  fresh: z.boolean().optional(),
  context: z.string().max(16_000).optional(),
  knobs: z
    .array(z.object({ label: z.string().max(80), value: z.number().min(0).max(100) }))
    .max(8)
    .optional(),
  /** Who plays what, and what the listener asked single players for. */
  band: z
    .array(z.object({ sound: z.enum(SOUND_NAMES), note: z.enum(["busier", "simpler"]).optional() }))
    .max(4)
    .optional(),
  fromBar: z.number().int().min(1).max(MAX_BAR).optional(),
  toBar: z.number().int().min(1).max(MAX_BAR).optional(),
  byokKey: z.string().min(1).max(300).optional(),
});

/** One request is one section: it counts once against the free tier, so it can't ask for a whole album. */
export const composeRequestSchema = requestShape.refine(
  ({ fromBar = 1, toBar = fromBar }) => toBar >= fromBar && toBar < fromBar + MAX_SECTION_BARS,
  "Ask for 1 to 4 bars at a time.",
);

export type ComposeRequest = z.infer<typeof composeRequestSchema>;

const PREAMBLE = `You are Suitcase, a band in a suitcase. The listener describes a feeling and you play an instrumental song for it: drums, guitar chords, bass and a piano melody. You improvise: each answer holds only the next few bars, and it is played live while you write the ones after it. Answer ONLY in OpenUI Lang, never in prose, and never inside code fences.

Write root = Song(...) with every part inline in its arrays, one component per line, in this exact order:
1. The Song header (title, bpm, key, scale, and how many bars this answer holds).
2. When you open a song: first the band, one Player for each of the four chairs, chosen for this feeling. Then, in the same array, 2 to 3 Knob or Toggle controls named after feelings in the prompt (for example "loneliness", "let it resolve hopefully"). Each pulls levers: tempo, loudness, brightness, space, swing, density, rain (rain on the window), crackle (old vinyl), with + or - for the direction that turning the control up pushes. Use rain or crackle only when the feeling really has rain or an old record in it. After the opening write [], unless told the listener just said something new that calls for a new control or a different instrument.
3. One DrumPattern for the bars you were asked for (a second one only for a fill in the last bar).
4. Then the music bar by bar, because each bar plays as soon as it is written: for the first bar, its Chord(s), then its bass Notes, then its piano Notes; then the same for the next bar. Never go back to an earlier bar, and stop after the last bar you were asked for.`;

/** An opening and the bars after it: what every answer should look like. */
const OPENING_EXAMPLE = `root = Song("Empty Rooms", 70, "A", "minor", 2, [
  Player("upright piano"),
  Player("acoustic guitar"),
  Player("upright bass"),
  Player("brushes"),
  Knob("loneliness", "tempo:-,loudness:-,brightness:-,space:+,density:-", 40),
  Toggle("let it resolve hopefully", "brightness:+,loudness:+", false)
], [
  DrumPattern(1, 2, "x.......x.......", "....x.......x...", "x.x.x.x.x.x.x.x."),
  Chord("Am", 1, 1, 4, true),
  Note("bass", "A2", 1, 1, 4, 0.8),
  Chord("F", 2, 1, 4, true),
  Note("bass", "F2", 2, 1, 4, 0.8),
  Note("piano", "A4", 2, 1, 1.5, 0.7),
  Note("piano", "G4", 2, 2.5, 0.5, 0.6),
  Note("piano", "F4", 2, 3, 1, 0.65),
  Note("piano", "E4", 2, 4, 1, 0.6)
])`;

const NEXT_EXAMPLE = `root = Song("Empty Rooms", 70, "A", "minor", 2, [], [
  DrumPattern(3, 2, "x.......x.....x.", "....x.......x...", "x.x.x.x.x.x.x.x."),
  Chord("C", 3, 1, 4, true),
  Note("bass", "C3", 3, 1, 2, 0.8),
  Note("bass", "G2", 3, 3, 2, 0.75),
  Note("piano", "E4", 3, 1, 2, 0.7),
  Note("piano", "G4", 3, 3, 1, 0.65),
  Note("piano", "C5", 3, 4, 1, 0.75),
  Chord("G", 4, 1, 4, true),
  Note("bass", "G2", 4, 1, 4, 0.8),
  Note("piano", "B4", 4, 1, 1.5, 0.7),
  Note("piano", "A4", 4, 2.5, 0.5, 0.6),
  Note("piano", "G4", 4, 3, 2, 0.65)
])`;

/** Answering "make it rain" mid-song: one new control in the first array, then the next bars. */
const RAIN_EXAMPLE = `root = Song("Empty Rooms", 70, "A", "minor", 2, [
  Knob("rain", "rain:+,brightness:-", 60)
], [
  DrumPattern(5, 2, "x...............", "........x.......", "x...x...x...x..."),
  Chord("Dm7", 5, 1, 4, true),
  Note("bass", "D2", 5, 1, 4, 0.75),
  Note("piano", "F4", 5, 1, 2, 0.65),
  Note("piano", "E4", 5, 3, 2, 0.6),
  Chord("Am7", 6, 1, 4, true),
  Note("bass", "A2", 6, 1, 4, 0.75),
  Note("piano", "C4", 6, 1, 3, 0.6)
])`;

const RULES = [
  "Write exactly one parts array: open it after the controls, put every DrumPattern, Chord and Note straight into it, and close it once, after the last note of the last bar. No array per bar, no arrays inside it, no named parts, nothing after the closing ]).",
  "Cast the band for the feeling. Melody: upright piano, music box or violin. Chords: acoustic guitar, electric guitar or harp. Bass: electric bass, upright bass or synth bass. Drums: drum kit, brushes or drum machine. Choose the usual piano, acoustic guitar, electric bass and drum kit only when nothing else fits better.",
  'Note("piano", ...) is the melody player and Chord(...) the chords player, whatever they hold. Write for what they hold: long lines for a violin, short light notes for a music box, strummed chords for a harp, few hits for brushes.',
  "Stay strictly in the song's key and scale. Melody notes on strong beats belong to the current chord.",
  "Bar 1 of the song is an intro: drums, chord and bass only. The piano melody enters in bar 2.",
  "Melody: piano, between C4 and C6, singable phrases of 2 or 4 bars with rests. Pick up where the last bar left off.",
  "This song may play for a long time, so it must keep moving. A chord progression or a melody figure goes round twice in a row at most; compare with the chords and tune just played, then change it. Do not start every section on the home chord.",
  "Bass: between E1 and G3, mostly roots and fifths on strong beats.",
  'Chord symbols use these qualities only: "", m, 7, maj7, m7, dim, aug, sus2, sus4, add9, 5, 6, m6, 9, m9 (e.g. "Am7", "Fmaj7").',
  'DrumPattern steps are 16 characters: "x" hit, "X" accent, "." rest. Leave drums out entirely if the mood wants silence.',
  "Beats run from 1 to 4.75 within a bar; lengths are in beats. Never write two notes of the same instrument and pitch at the same time.",
  "Velocity is 0..1. Match tempo, density and dynamics to the feeling.",
];

/**
 * OpenUI's stock advice is to name components and define them after the root.
 * A song has to arrive in playing order, so that advice contradicts ours, and a
 * model that follows half of each writes parts the song never refers to.
 */
const CONFLICTING_ADVICE = [
  /^4\. Use references for readability.*\n/m,
  / Sub-components can be inline or referenced; prefer references for better streaming\./,
  /## Hoisting & Streaming \(CRITICAL\)[\s\S]*?(?=## Examples)/,
  /^2\. Every referenced name is defined\..*\n/m,
];

let cachedSystemPrompt: string | null = null;

export function systemPrompt(): string {
  cachedSystemPrompt ??= CONFLICTING_ADVICE.reduce(
    (prompt, advice) => prompt.replace(advice, ""),
    generateSystemPrompt({
      library: spec as LibrarySpec,
      promptOptions: { preamble: PREAMBLE, examples: [OPENING_EXAMPLE, NEXT_EXAMPLE, RAIN_EXAMPLE], additionalRules: RULES },
    }),
  );
  return cachedSystemPrompt;
}

function knobLines(knobs: ComposeRequest["knobs"]): string {
  if (!knobs?.length) return "(no controls)";
  return knobs.map((k) => `- ${k.label}: ${Math.round(k.value)}/100`).join("\n");
}

function bandLines(band: NonNullable<ComposeRequest["band"]>): string {
  return band
    .map(({ sound, note }) => `- ${CHAIR_NAMES[chairOf(sound)]}: ${sound}${note ? ` (the listener asked this player to play ${note})` : ""}`)
    .join("\n");
}

function userMessage(req: ComposeRequest): string {
  if (req.mode === "new") {
    return `The listener's prompt: "${req.prompt}"\n\nOpen the song: the header, the controls and bars 1..${OPENING_BARS} only. You will be asked for the next bars while these play.`;
  }
  const from = req.fromBar ?? 1;
  const to = req.toBar ?? from + 1;
  const count = to - from + 1;
  const task =
    req.mode === "ending"
      ? `These are the last bars of the song. Write bars ${from}..${to} as its ending: slow the movement down, resolve to the home chord, and let the final chord and notes ring through the last bar.`
      : `Write bars ${from}..${to}, following straight on from the last bar.\n${planFor(from, to).join("\n")}`;
  const closing =
    req.fresh && req.direction
      ? `Write root = Song(...) with the same title, bpm, key and scale, ${count} for bars, and parts only for bars ${from}..${to}, using absolute bar numbers: DrumPattern(${from}, ${count}, ...) and so on. In the first array put only what the listener's words call for. If they name something a new control would let them play with, write one Knob or Toggle for it, named in their words, and pull the levers that make it true. If they ask for a different instrument, write that Player. If neither, write []. Never repeat a control that is already there.`
      : `Write root = Song(...) with the same title, bpm, key and scale, ${count} for bars, an empty knobs array [], and parts only for bars ${from}..${to}, using absolute bar numbers: DrumPattern(${from}, ${count}, ...) and so on.`;
  return [
    `The listener's prompt: "${req.prompt}"`,
    `The song so far:\n${req.context ?? ""}`,
    `The controls right now (0 = not at all, 100 = as much as possible). Let the new bars follow them:\n${knobLines(req.knobs)}`,
    ...(req.band?.length ? [`The band right now. Write for what they hold:\n${bandLines(req.band)}`] : []),
    ...(req.direction ? [`While it was playing, the listener told the band: "${req.direction}". Make that clearly heard from here on, while it stays the same song.`] : []),
    task,
    closing,
  ].join("\n\n");
}

export function buildMessages(req: ComposeRequest): ChatMessage[] {
  return [
    { role: "system", content: systemPrompt() },
    { role: "user", content: userMessage(req) },
  ];
}
