# Model benchmark

How to run (needs `OPENROUTER_API_KEY` in the environment or `.env.local`):

```bash
npx tsx scripts/bench-models.ts <model> [model...]
```

Each model writes a song for three fixed prompts ("a sad, lonely melody that will make me sad", "an upbeat chase scene", "a warm lo-fi evening"). The table averages them:

- **TTFT ms**: time to the first streamed token.
- **tok/s**: completion tokens per second after the first token.
- **ms to bar 1**: time until a part in bar 2 has been parsed, which is when playback can start.
- **events**: playable events after expansion.
- **parse errors**: OpenUI validation errors over the three runs (a missing `Song` header counts as one).
- **skipped %**: notes and chords dropped as invalid (bad pitch, unknown chord, beat out of range).
- **cost USD**: total for the three runs.

**Choice rule:** among models with 0 parse errors and under 5% skipped, pick the lowest "ms to bar 1". Then the owner listens to one output from each of the top two before setting `SUITCASE_MODEL`.

## Results

The side-by-side comparison has not been run. The model was picked by hand: `SUITCASE_MODEL`, or `DEFAULT_MODEL` in `src/server/openrouter.ts` when that is empty.

## Writing while it plays

`OPENROUTER_API_KEY=... npx tsx scripts/bench-live.ts [model]` writes three songs section by section and compares each section's writing time with how long it lasts.

2026-12-11, `deepseek/deepseek-v4.1-flash-1017`: median 1.2 s and worst 2.2 s per section over 24 requests, for sections that last 3.2 to 7.7 s. Seven of the 24 came back with drums only, which led to the finding below; the routing table was measured after the fix.

**Host to avoid:** OpenRouter's "Particle AI" stops sending text at repeating drum patterns and reports `length`: 3 of 3 answers cut off, against 0 of 13 from other hosts in the same test. `src/server/openrouter.ts` leaves it out.

Routing, 12 requests each, without that host (still `deepseek/deepseek-v4.1-flash-1017`):

| routing | median | p90 | worst | cost per section |
|---|---|---|---|---|
| fastest (used) | 1.5 s | 2.2 s | 4.0 s | $0.0012 |
| fastest, price capped | 2.2 s | 2.6 s | 2.6 s | $0.0005 |
| lowest latency, price capped | 2.4 s | 2.8 s | 3.0 s | $0.0003 |
| OpenRouter's default, price capped | 2.2 s | 2.9 s | 8.9 s | $0.0002 |

2026-12-11, `meta/muse-ember-1.1:free` (the default since then), 18 requests at the lowest thinking setting, which it can't go below: no parse errors, $0.

| sections of | median | worst | they last |
|---|---|---|---|
| 2 bars | 3.7 s | 4.0 s | 3.5 to 8.3 s |
| 4 bars | 5.2 s | 13.5 s | 7.3 to 15.5 s |

The music starts 2 to 4 s after the prompt. The slow one thought for 11 s before its first word; the app gives up on silence after 8 s and asks again.

OpenRouter allows a free model 20 requests a minute and 50 a day, or 1,000 a day once 10 credits have been bought, for everyone who uses the same key together.

## Keeping a song a song

The fix below went too far: with no tune ever coming back, listeners heard the songs as random. Since then the plan (`src/lang/form.ts`) is verse, chorus, verse, chorus, bridge, chorus, eight bars each. A part plays its four-bar chord loop twice, and one that comes back goes like its first time. The memory (`src/lang/memory.ts`) shows the model those bars in full. `bench-live.ts` should now print **high** shares of repeats from bar 5 on, so the numbers below are history, not a goal.

## Keeping a long song from looping

`bench-live.ts` also prints how often two bars in a row have the same chords, or the same tune, as two of the eight bars before them. Before: songs logged from the app, when the model was shown its last 8 bars in full. After: two songs from the script, with the plan and the short memory (`src/lang/form.ts`, `src/lang/memory.ts`).

| | song | bars | same chords | same tune |
|---|---|---|---|---|
| before | Quick Joy, 132 BPM | 35 | 59% | 12% |
| before | Frantic Punk Sprint, 190 BPM | 48 | 47% | 33% |
| before | A Coat With No One In It, 62 BPM | 38 | 29% | 9% |
| after | Quick Joy, 152 BPM | 34 | 6% | 0% |
| after | Rain On An Empty Platform, 62 BPM | 26 | 4% | 0% |

## Mid-song controls (Plan C)

To measure how reliably the model builds controls and swaps players on fresh mid-song directions (`"make it rain"`, `"now make it hopeful"`, `"faster"`, `"swap the piano for a violin"`), run:

```bash
DIRECTIONS="make it rain|now make it hopeful|faster|swap the piano for a violin" SECTIONS=2 npx tsx scripts/bench-live.ts
```

Not run yet in this environment (`OPENROUTER_API_KEY` is not set in the shell). Run 3 passes with a live key to verify that `"make it rain"` pulls `rain:+`, `"swap the piano for a violin"` emits `Player("violin")`, `"faster"` usually emits `[]`, and median section time stays within 15% of the Plan A baseline above.
