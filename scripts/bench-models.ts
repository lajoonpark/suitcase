/**
 * Compare OpenRouter models for Suitcase: speed to the first playable bar and
 * how well they write our OpenUI Lang.
 *
 *   npx tsx scripts/bench-models.ts <model> [model...]
 *
 * Reads OPENROUTER_API_KEY from the environment or .env.local (never printed).
 */
import { buildMessages } from "../src/lang/prompt";
import { parseProgram, streamBar, type ParsedProgram } from "../src/lang/parse";
import { expandAll, expandChord, expandNote } from "../src/music/expand";
import { streamCompletion } from "../src/server/openrouter";

const PROMPTS = ["a sad, lonely melody that will make me sad", "an upbeat chase scene", "a warm lo-fi evening"];

interface Run {
  ttftMs: number;
  tokensPerSec: number;
  msToBar1: number;
  events: number;
  parseErrors: number;
  skipped: number;
  parts: number;
  costUsd: number;
}

function skippedParts(p: ParsedProgram): number {
  return p.notes.filter((n) => expandNote(n) === null).length + p.chords.filter((c) => expandChord(c).length === 0).length;
}

async function runOnce(apiKey: string, model: string, prompt: string): Promise<Run> {
  let usage = { costUsd: 0, completionTokens: 0 };
  const t0 = performance.now();
  const stream = await streamCompletion({
    apiKey,
    model,
    messages: buildMessages({ mode: "new", prompt }),
    onUsage: (u) => (usage = u),
  });
  const reader = stream.getReader();
  let text = "";
  let firstAt = 0;
  let bar1At = 0;
  // Read to the end: the usage (cost) chunk arrives after the last content delta.
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!firstAt) firstAt = performance.now();
    text += value;
    if (!bar1At && streamBar(parseProgram(text, false)) >= 2) bar1At = performance.now();
  }
  const endAt = performance.now();
  const program = parseProgram(text, true);
  const genSeconds = Math.max(0.001, (endAt - (firstAt || t0)) / 1000);
  return {
    ttftMs: Math.round((firstAt || endAt) - t0),
    tokensPerSec: Math.round(usage.completionTokens / genSeconds),
    msToBar1: bar1At ? Math.round(bar1At - t0) : NaN,
    events: expandAll(program).length,
    parseErrors: program.errors.length + (program.header ? 0 : 1),
    skipped: skippedParts(program),
    parts: program.notes.length + program.chords.length + program.drums.length,
    costUsd: usage.costUsd,
  };
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // optional
  }
  const apiKey = process.env.OPENROUTER_API_KEY;
  const models = process.argv.slice(2);
  if (!apiKey || models.length === 0) {
    console.error("usage: OPENROUTER_API_KEY=... npx tsx scripts/bench-models.ts <model> [model...]");
    process.exit(1);
  }
  const rows: string[] = [
    "| model | TTFT ms | tok/s | ms to bar 1 | events | parse errors | skipped % | cost USD |",
    "|---|---|---|---|---|---|---|---|",
  ];
  for (const model of models) {
    try {
      const runs: Run[] = [];
      for (const prompt of PROMPTS) runs.push(await runOnce(apiKey, model, prompt));
      const parts = runs.reduce((a, r) => a + r.parts, 0);
      const skipped = runs.reduce((a, r) => a + r.skipped, 0);
      rows.push(
        `| ${model} | ${Math.round(avg(runs.map((r) => r.ttftMs)))} | ${Math.round(avg(runs.map((r) => r.tokensPerSec)))} | ${Math.round(avg(runs.map((r) => r.msToBar1)))} | ${Math.round(avg(runs.map((r) => r.events)))} | ${runs.reduce((a, r) => a + r.parseErrors, 0)} | ${parts ? ((100 * skipped) / parts).toFixed(1) : "n/a"} | ${runs.reduce((a, r) => a + r.costUsd, 0).toFixed(4)} |`,
      );
    } catch (err) {
      rows.push(`| ${model} | error: ${err instanceof Error ? err.message : String(err)} |||||||`);
    }
    console.log(rows[rows.length - 1]);
  }
  console.log("\n" + rows.join("\n"));
}

void main();
