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

Not run yet: no OpenRouter key was available when the script was written. Until a model is chosen, the app falls back to `DEFAULT_MODEL` in `src/server/openrouter.ts`.

## Writing while it plays

`OPENROUTER_API_KEY=... npx tsx scripts/bench-live.ts [model]` writes three songs section by section and compares each section's writing time with how long it lasts.

2026-12-11, `deepseek/deepseek-v4.1-flash-1017`: median 1.2 s and worst 2.2 s per section over 24 requests, for sections that last 3.2 to 7.7 s. Seven of the 24 came back with drums only, which led to the finding below; the routing table was measured after the fix.

**Host to avoid:** OpenRouter's "Particle AI" stops sending text at repeating drum patterns and reports `length`: 3 of 3 answers cut off, against 0 of 13 from other hosts in the same test. `src/server/openrouter.ts` leaves it out.

Routing, 12 requests each, without that host:

| routing | median | p90 | worst | cost per section |
|---|---|---|---|---|
| fastest (used) | 1.5 s | 2.2 s | 4.0 s | $0.0012 |
| fastest, price capped | 2.2 s | 2.6 s | 2.6 s | $0.0005 |
| lowest latency, price capped | 2.4 s | 2.8 s | 3.0 s | $0.0003 |
| OpenRouter's default, price capped | 2.2 s | 2.9 s | 8.9 s | $0.0002 |
