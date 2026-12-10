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
