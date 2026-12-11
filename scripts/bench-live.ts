/**
 * Can a model write the song while it plays? Writes a few songs the way the
 * app does, section by section, and compares each section's writing time with
 * how long it lasts.
 *
 *   npx tsx scripts/bench-live.ts [model]
 *
 * Reads OPENROUTER_API_KEY from the environment (never printed). SHOW=1 also
 * prints some of what the model wrote. SONGS, SECTIONS and SECTION_BARS change
 * how much is written; at 2 bars a section, 8 sections make an 18-bar song.
 */
import { castFrom, playersOf } from "../src/band/sounds";
import { formatBars } from "../src/lang/format";
import { songMemory } from "../src/lang/memory";
import { parseProgram, streamBar } from "../src/lang/parse";
import { buildMessages, OPENING_BARS, type ComposeRequest } from "../src/lang/prompt";
import { DEFAULT_MODEL, streamCompletion } from "../src/server/openrouter";

const PROMPTS = ["a sad, lonely melody that will make me sad", "an upbeat chase scene", "quick joy"];
const DIRECTIONS = (process.env.DIRECTIONS ?? "").split("|").filter(Boolean);
const SONGS = Number(process.env.SONGS ?? (DIRECTIONS.length || PROMPTS.length));
const SECTIONS = Number(process.env.SECTIONS ?? 8);
const SECTION_BARS = Number(process.env.SECTION_BARS ?? 2);

async function write(apiKey: string, model: string, req: ComposeRequest) {
  const t0 = performance.now();
  let first = 0;
  let firstBar = 0;
  let text = "";
  let cost = 0;
  const stream = await streamCompletion({ apiKey, model, messages: buildMessages(req), onUsage: (u) => (cost = u.costUsd) });
  const reader = stream.getReader();
  const from = req.fromBar ?? 1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    first ||= performance.now() - t0;
    text += value;
    if (!firstBar && streamBar(parseProgram(text, false)) > from) firstBar = performance.now() - t0;
  }
  const total = performance.now() - t0;
  return { text, first, firstBar: firstBar || total, total, cost, program: parseProgram(text, true) };
}

type Written = Awaited<ReturnType<typeof write>>;

function describe(r: Written, from: number, to: number, barSec: number): string {
  const lines = [...formatBars(r.program, from, to).values()].flat();
  const count = (start: string) => lines.filter((l) => l.startsWith(start)).length;
  const stray = r.program.notes.filter((n) => n.bar < from || n.bar > to).length;
  const chords = lines.filter((l) => l.startsWith("Chord")).map((l) => l.split('"')[1]);
  return [
    `first ${Math.round(r.first)}ms, first bar ${Math.round(r.firstBar)}ms, all ${Math.round(r.total)}ms`,
    `plays ${((to - from + 1) * barSec).toFixed(1)}s`,
    `drums ${count("Drum")} bass ${count('Note("bass"')} piano ${count('Note("piano"')} stray ${stray} errors ${r.program.errors.length}`,
    chords.join(" "),
  ].join(" | ");
}

/** How often two bars in a row have the same chords, or the same tune, as two of the eight bars before them. */
function repeats(bars: Map<number, string[]>): string {
  const names = (bar: number, start: RegExp) => (bars.get(bar) ?? []).flatMap((l) => start.exec(l)?.[1] ?? []).join(" ");
  const share = (start: RegExp) => {
    const pair = (bar: number) => `${names(bar, start)} | ${names(bar + 1, start)}`;
    let same = 0;
    let all = 0;
    for (let bar = 3; bar < bars.size; bar++) {
      all++;
      if (Array.from({ length: Math.min(8, bar - 1) }, (_, i) => bar - 1 - i).some((b) => pair(b) === pair(bar))) same++;
    }
    return `${Math.round((100 * same) / all)}%`;
  };
  return `chords ${share(/^Chord\("([^"]+)"/)}, tune ${share(/^Note\("piano", "([^"]+)"/)}`;
}

async function main() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set");
  const model = process.argv[2] ?? DEFAULT_MODEL;
  const totals: number[] = [];
  let spent = 0;
  for (let s = 0; s < SONGS; s++) {
    const prompt = PROMPTS[s % PROMPTS.length];
    const dir = DIRECTIONS[s] ?? "now make it hopeful";
    const opening = await write(apiKey, model, { mode: "new", prompt });
    totals.push(opening.total);
    spent += opening.cost;
    const { header, knobs, players } = opening.program;
    if (!header) {
      console.log(`\n## ${prompt}: no song header\n${opening.text}`);
      continue;
    }
    const barSec = 240 / header.bpm;
    console.log(`\n## ${prompt} (${dir}): ${header.title}, ${header.key} ${header.scale}, ${header.bpm} BPM, ${knobs.length} knobs, band: ${players.join(", ") || "none named"}`);
    console.log(`1..2: ${describe(opening, 1, OPENING_BARS, barSec)}`);
    if (process.env.SHOW) console.log(opening.text);
    const bars = formatBars(opening.program, 1, OPENING_BARS);
    const dirAt = DIRECTIONS.length ? 0 : Math.floor(SECTIONS / 2);
    for (let i = 0; i < SECTIONS; i++) {
      const from = OPENING_BARS + 1 + i * SECTION_BARS;
      const to = from + SECTION_BARS - 1;
      const ending = i === SECTIONS - 1;
      const fresh = !ending && i === dirAt;
      const section = await write(apiKey, model, {
        mode: ending ? "ending" : "next",
        prompt,
        direction: i >= dirAt ? dir : undefined,
        ...(fresh && { fresh: true }),
        knobs: knobs.map((k) => ({ label: k.label, value: k.kind === "toggle" ? k.value * 100 : k.value })),
        context: songMemory(header, bars, from, to, ending),
        band: playersOf(castFrom(players)).map((sound) => ({ sound })),
        fromBar: from,
        toBar: to,
      });
      totals.push(section.total);
      spent += section.cost;
      const extras = [
        ...section.program.players.map((p) => `Player(${p})`),
        ...section.program.knobs.map((k) => `${k.kind}(${k.label}:${k.levers.map((l) => `${l.lever}:${l.dir > 0 ? "+" : "-"}`).join(",")})`),
      ];
      const tag = ending ? " (ending)" : fresh ? ` (fresh "${dir}" -> ${extras.join(", ") || "[]"})` : "";
      console.log(`${from}..${to}${tag}: ${describe(section, from, to, barSec)}`);
      if (process.env.SHOW && (i === 0 || fresh || ending)) console.log(section.text);
      for (const [bar, lines] of formatBars(section.program, from, to)) bars.set(bar, lines);
    }
    console.log(`repeats: ${repeats(bars)}`);
  }
  totals.sort((a, b) => a - b);
  const at = (q: number) => Math.round(totals[Math.min(totals.length - 1, Math.floor(totals.length * q))]);
  console.log(`\nwriting time: median ${at(0.5)}ms, p90 ${at(0.9)}ms, worst ${at(1)}ms over ${totals.length} requests, $${spent.toFixed(4)}`);
}

void main();
