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

/** How many of the listener's messages before the latest one the band still goes by. */
export const MAX_EARLIER = 2;

const requestShape = z.object({
  mode: z.enum(["new", "next", "ending"]),
  prompt: z.string().trim().min(1).max(300),
  /** What the listener last told the band while the song was playing. */
  direction: z.string().trim().min(1).max(300).optional(),
  /** What they told it before that, oldest first. */
  earlier: z.array(z.string().trim().min(1).max(300)).max(MAX_EARLIER).optional(),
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

const PREAMBLE = `You are Suitcase, a band in a suitcase. The listener describes a feeling and you play an instrumental song for it: drums, guitar chords, bass and a piano melody. Each answer holds only the next few bars, and it is played live while you write the ones after it. It has to sound like a song somebody wrote, not like noodling: a short hook people can hum, over a chord loop that comes round again and again. Answer ONLY in OpenUI Lang, never in prose, and never inside code fences.

Write root = Song(...) with every part inline in its arrays, one component per line, in this exact order:
1. The Song header (title, bpm, key, scale, and how many bars this answer holds).
2. When you open a song: first the band, one Player for each of the four chairs, chosen for this feeling. Then, in the same array, 2 to 3 Knob or Toggle controls named after feelings in the prompt (for example "loneliness", "let it resolve hopefully"). Each pulls levers: tempo, loudness, brightness, space, swing, density, rain (rain on the window), crackle (old vinyl), with + or - for the direction that turning the control up pushes. Use rain or crackle only when the feeling really has rain or an old record in it. After the opening write [], unless told the listener just said something new that calls for a new control, a different instrument or a different style of music. A switch of style changes the whole band and all the controls.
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
  Note("bass", "A2", 1, 1, 3, 0.8),
  Note("bass", "E2", 1, 4, 1, 0.7),
  Note("piano", "E4", 1, 1, 1.5, 0.7),
  Note("piano", "A4", 1, 2.5, 0.5, 0.65),
  Note("piano", "C5", 1, 3, 2, 0.75),
  Chord("F", 2, 1, 4, true),
  Note("bass", "F2", 2, 1, 3, 0.8),
  Note("bass", "C3", 2, 4, 1, 0.7),
  Note("piano", "C5", 2, 1, 1.5, 0.7),
  Note("piano", "B4", 2, 2.5, 0.5, 0.6),
  Note("piano", "A4", 2, 3, 1.5, 0.65)
])`;

/** The answer to the hook: its rhythm again, on the rest of the chord loop. */
const NEXT_EXAMPLE = `root = Song("Empty Rooms", 70, "A", "minor", 2, [], [
  DrumPattern(3, 2, "x.......x.......", "....x.......x...", "x.x.x.x.x.x.x.x."),
  Chord("C", 3, 1, 4, true),
  Note("bass", "C3", 3, 1, 3, 0.8),
  Note("bass", "G2", 3, 4, 1, 0.7),
  Note("piano", "E4", 3, 1, 1.5, 0.7),
  Note("piano", "G4", 3, 2.5, 0.5, 0.65),
  Note("piano", "C5", 3, 3, 2, 0.75),
  Chord("G", 4, 1, 4, true),
  Note("bass", "G2", 4, 1, 3, 0.8),
  Note("bass", "D3", 4, 4, 1, 0.7),
  Note("piano", "B4", 4, 1, 1.5, 0.7),
  Note("piano", "A4", 4, 2.5, 0.5, 0.6),
  Note("piano", "G4", 4, 3, 1.5, 0.65)
])`;

/** Answering "make it rain" mid-song: one new control in the first array, then the hook again (bars 1 and 2), played the way they asked. */
const RAIN_EXAMPLE = `root = Song("Empty Rooms", 70, "A", "minor", 2, [
  Knob("rain", "rain:+,brightness:-", 60)
], [
  DrumPattern(5, 2, "x.......x.......", "............x...", "x...x...x...x..."),
  Chord("Am7", 5, 1, 4, true),
  Note("bass", "A2", 5, 1, 4, 0.7),
  Note("piano", "E4", 5, 1, 1.5, 0.6),
  Note("piano", "A4", 5, 2.5, 0.5, 0.55),
  Note("piano", "C5", 5, 3, 2, 0.65),
  Chord("Fmaj7", 6, 1, 4, true),
  Note("bass", "F2", 6, 1, 4, 0.7),
  Note("piano", "C5", 6, 1, 1.5, 0.6),
  Note("piano", "B4", 6, 2.5, 0.5, 0.5),
  Note("piano", "A4", 6, 3, 1.5, 0.55)
])`;

/** Answering "switch to jazz" mid-song: all four players and a whole new set of controls, then the next bars of the same song (its bars 3 and 4) in that style. */
const SWITCH_EXAMPLE = `root = Song("Empty Rooms", 70, "A", "minor", 2, [
  Player("upright piano"),
  Player("electric guitar"),
  Player("upright bass"),
  Player("brushes"),
  Knob("late-night swing", "swing:+,density:+", 75),
  Knob("smoky room", "space:+,brightness:-", 60),
  Toggle("last call", "tempo:-,loudness:-", false)
], [
  DrumPattern(7, 2, "x.........x.....", "....x.......x...", "x...x.x.x...x.x."),
  Chord("Cmaj7", 7, 1, 1.5, false),
  Chord("Cmaj7", 7, 3.5, 1, false),
  Note("bass", "C3", 7, 1, 1, 0.75),
  Note("bass", "E3", 7, 2, 1, 0.7),
  Note("bass", "G2", 7, 3, 1, 0.75),
  Note("bass", "A2", 7, 4, 1, 0.7),
  Note("piano", "E4", 7, 1, 1.5, 0.65),
  Note("piano", "G4", 7, 2.5, 0.5, 0.6),
  Note("piano", "C5", 7, 3, 2, 0.7),
  Chord("G9", 8, 1, 1.5, false),
  Chord("G9", 8, 3.5, 1, false),
  Note("bass", "G2", 8, 1, 1, 0.75),
  Note("bass", "B2", 8, 2, 1, 0.7),
  Note("bass", "D3", 8, 3, 1, 0.75),
  Note("bass", "E3", 8, 4, 1, 0.7),
  Note("piano", "B4", 8, 1, 1.5, 0.65),
  Note("piano", "D5", 8, 2.5, 0.5, 0.6),
  Note("piano", "A4", 8, 3, 1.5, 0.65)
])`;

const RULES = [
  "Write exactly one parts array: open it after the controls, put every DrumPattern, Chord and Note straight into it, and close it once, after the last note of the last bar. No array per bar, no arrays inside it, no named parts, nothing after the closing ]).",
  "Cast the band for the feeling. Melody: upright piano, music box or violin. Chords: acoustic guitar, electric guitar or harp. Bass: electric bass, upright bass or synth bass. Drums: drum kit, brushes or drum machine. Choose the usual piano, acoustic guitar, electric bass and drum kit only when nothing else fits better.",
  'Note("piano", ...) is the melody player and Chord(...) the chords player, whatever they hold. Write for what they hold: long lines for a violin, short light notes for a music box, strummed chords for a harp, few hits for brushes.',
  "Stay strictly in the song's key and scale. Melody notes on strong beats belong to the current chord.",
  "The examples show the form, not the music. Pick a key, a chord loop, a rhythm and a tune of your own that fit this listener's feeling and style; never reuse the ones in the examples.",
  "The hook starts in bar 1: two bars, one simple rhythm, 3 to 5 notes a bar, easy to hum. Everything else in the song grows out of it.",
  "Repetition makes it a song. Chords go round in a loop of four bars, usually one chord a bar. When the plan says that a bar goes like an earlier one, write that bar again under its new bar number: same chords, same melody pitches, beats and lengths, except for what the plan, the listener or the controls ask to change. Never wander off into new chords or a new tune the plan doesn't ask for.",
  "Melody: piano, between C4 and C6. Move mostly by step, with a leap now and then that steps back afterwards. Keep one rhythm going through a part, end a phrase on a long note of the chord, and leave a rest to breathe after it.",
  "Bass: between E1 and G3, mostly roots and fifths on strong beats, with the kick drum. Keep one bass rhythm through a part.",
  "Drums: keep one groove through a part, snare on beats 2 and 4 in most styles. Save changes for the fill at its end.",
  'Chord symbols use these qualities only: "", m, 7, maj7, m7, dim, aug, sus2, sus4, add9, 5, 6, m6, 9, m9 (e.g. "Am7", "Fmaj7").',
  'DrumPattern steps are 16 characters: "x" hit, "X" accent, "." rest. Leave drums out entirely if the mood wants silence.',
  "Beats run from 1 to 4.75 within a bar; lengths are in beats. Never write two notes of the same instrument and pitch at the same time.",
  "If the listener names a tempo (\"120bpm\"), write exactly that number as bpm. Otherwise match it to the feeling. A song opens at the bpm you write, wherever its controls start, so never adjust it for them.",
  "Velocity is 0..1. Match density and dynamics to the feeling.",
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
      promptOptions: { preamble: PREAMBLE, examples: [OPENING_EXAMPLE, NEXT_EXAMPLE, RAIN_EXAMPLE, SWITCH_EXAMPLE], additionalRules: RULES },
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

/** The session takes all four players plus controls as a switch: see SongSession.write(). */
const STYLE_SWITCH = `One exception: if their latest words move the song to another genre or style of music ("switch to EDM", "make it jazz", "now lo-fi"), rebuild the whole desk, even if they name no instrument or control:
- First write all four Player lines, one for each chair, with the sounds that fit the new style best. Include a player who stays the same. For example a drum machine and synth bass for EDM, brushes and an upright bass for jazz.
- Then write 2 to 3 new Knob or Toggle controls, which replace every control there is now. Name them after what a listener would want to play with in the new style (for EDM "build-up", "bass drop", "neon lights"), not after the old scene, and set where they start so that the new style is heard at once.
- Write the drums, chords, bass and melody the way the new style plays them, not as they were in the last bars. Keep the tune recognisable.
Write all four players only for a switch like this.`;

function userMessage(req: ComposeRequest): string {
  if (req.mode === "new") {
    return `The listener's prompt: "${req.prompt}"\n\nOpen the song: the header, the controls and bars 1..${OPENING_BARS} only, with the hook and the first two chords of the loop. You will be asked for the next bars while these play.`;
  }
  const from = req.fromBar ?? 1;
  const to = req.toBar ?? from + 1;
  const count = to - from + 1;
  const task =
    req.mode === "ending"
      ? `These are the last bars of the song. Write bars ${from}..${to} as its ending: slow the movement down, recall the hook one last time, resolve to the home chord, and let the final chord and notes ring through the last bar.`
      : `Write bars ${from}..${to}, following straight on from the last bar. The plan for them:\n${planFor(from, to).join("\n")}`;
  const closing =
    req.fresh && req.direction
      ? `Write root = Song(...) with the same title, bpm, key and scale, ${count} for bars, and parts only for bars ${from}..${to}, using absolute bar numbers: DrumPattern(${from}, ${count}, ...) and so on. In the first array put only what the listener's words call for. Only their latest words count here, not the earlier ones. If they name something a new control would let them play with, write one Knob or Toggle for it, named in their words, and pull the levers that make it true. Pull tempo only if their words ask for another speed: it changes the song at once. If they ask for a different instrument, write that Player. If neither, write []. Never repeat a control that is already there.\n\n${STYLE_SWITCH}`
      : `Write root = Song(...) with the same title, bpm, key and scale, ${count} for bars, an empty knobs array [], and parts only for bars ${from}..${to}, using absolute bar numbers: DrumPattern(${from}, ${count}, ...) and so on.`;
  return [
    `The listener's prompt: "${req.prompt}"`,
    `The song so far:\n${req.context ?? ""}`,
    `The controls right now (0 = not at all, 100 = as much as possible). Let the new bars follow them:\n${knobLines(req.knobs)}`,
    ...(req.band?.length ? [`The band right now. Write for what they hold:\n${bandLines(req.band)}`] : []),
    ...(req.direction && req.earlier?.length
      ? [`Earlier, the listener told the band, oldest first:\n${req.earlier.map((said) => `- "${said}"`).join("\n")}\nKeep playing that way, including any style of music they switched to, except where something they said later goes against it. Change no controls or players for these.`]
      : []),
    ...(req.direction ? [`While it was playing, the listener told the band: "${req.direction}". Make that clearly heard from here on, while it stays the same song: where the plan brings bars back, the tune stays recognisable, played their way.`] : []),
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
