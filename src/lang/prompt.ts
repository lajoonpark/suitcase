import { generateSystemPrompt, type LibrarySpec } from "@openuidev/lang-core";
import { z } from "zod/v4";
import type { ChatMessage } from "@/server/openrouter";
import { promptExample } from "./fixtures/sad";
import spec from "./openui.spec.json";

export type ComposeMode = "new" | "rewrite" | "continue";

export const composeRequestSchema = z.object({
  mode: z.enum(["new", "rewrite", "continue"]),
  prompt: z.string().trim().min(1).max(300),
  context: z.string().max(40_000).optional(),
  knobs: z
    .array(z.object({ label: z.string().max(80), value: z.number().min(0).max(100) }))
    .max(8)
    .optional(),
  fromBar: z.number().int().min(1).max(256).optional(),
  toBar: z.number().int().min(1).max(256).optional(),
  byokKey: z.string().min(1).max(300).optional(),
});

export type ComposeRequest = z.infer<typeof composeRequestSchema>;

const PREAMBLE = `You are Suitcase, a band in a suitcase. The listener describes a feeling and you compose a short instrumental sketch for it: drums, guitar chords, bass and a piano melody. Your answer is played live while you write it, so you answer ONLY in OpenUI Lang, never in prose, and never inside code fences.

Write root = Song(...) with every part inline in its arrays, one component per line, in this exact order:
1. The Song header (title, bpm, key, scale, bars).
2. 2 to 4 Knob or Toggle controls named after feelings in the prompt (for example "loneliness", "let it resolve hopefully"). Each pulls levers: tempo, loudness, brightness, space, swing, density, with + or - for the direction that turning the control up pushes.
3. DrumPattern lines (repeat one pattern for many bars; use fills sparingly).
4. Then the music bar by bar, because each bar plays as soon as the next one starts: for bar 1, its Chord(s), then its bass Notes, then its piano Notes; then the same for bar 2, and so on. Never go back to an earlier bar.`;

const RULES = [
  "Write exactly one parts array: open it after the controls, put every DrumPattern, Chord and Note straight into it, and close it once, after the last note of the last bar. No array per bar, no arrays inside it, no named parts, nothing after the closing ]).",
  "Stay strictly in the song's key and scale. Melody notes on strong beats belong to the current chord.",
  "Bar 1 is an intro: drums, chord and bass only. The piano melody enters in bar 2.",
  "Melody: piano, between C4 and C6, singable phrases of 2 or 4 bars with rests, ending on a chord tone.",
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
      promptOptions: { preamble: PREAMBLE, examples: [promptExample.trim()], additionalRules: RULES },
    }),
  );
  return cachedSystemPrompt;
}

function knobLines(knobs: ComposeRequest["knobs"]): string {
  if (!knobs?.length) return "(no controls)";
  return knobs.map((k) => `- ${k.label}: ${Math.round(k.value)}/100`).join("\n");
}

function userMessage(req: ComposeRequest): string {
  if (req.mode === "new") {
    return `The listener's prompt: "${req.prompt}"\n\nCompose an 8-bar song for it.`;
  }
  const from = req.fromBar ?? 1;
  const to = req.toBar ?? from + 7;
  const task =
    req.mode === "rewrite"
      ? `The listener turned the controls. Rewrite bars ${from}..${to} so the music matches the control values below (0 = not at all, 100 = as much as possible), while keeping the song recognizable.`
      : `Continue the song with bars ${from}..${to}, following on naturally from where it ends.`;
  return [
    `The listener's prompt: "${req.prompt}"`,
    `The song so far:\n${req.context ?? ""}`,
    `Current controls:\n${knobLines(req.knobs)}`,
    task,
    `Write root = Song(...) with the same title, bpm, key, scale and bars, an empty knobs array [], and parts only for bars ${from}..${to}, using absolute bar numbers.`,
  ].join("\n\n");
}

export function buildMessages(req: ComposeRequest): ChatMessage[] {
  return [
    { role: "system", content: systemPrompt() },
    { role: "user", content: userMessage(req) },
  ];
}
