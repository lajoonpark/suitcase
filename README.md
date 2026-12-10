# Suitcase

*a band in your suitcase*

Type a feeling ("a sad, lonely melody that will make me sad"). An AI band composes it live: drums, guitar chords, bass and a piano melody fall onto a keyboard and play as they land, while the model is still writing. It also builds knobs made for your prompt, like "loneliness" or "let it resolve hopefully". Turning one changes the sound instantly, and letting go has the AI rewrite the bars that are coming up. When it sounds right, export a MIDI file and drop it into Suno to turn the sketch into a full song.

Built for OpenUI's **Burn the Chat** buildathon (Application track). The model answers in [OpenUI Lang](https://openui.com/docs/openui-lang): the song header and knobs are visible OpenUI components, and every note is an OpenUI component that draws nothing and lands on a shared timeline instead.

## How it works

```
prompt ──► /api/compose ──► OpenRouter (streams OpenUI Lang)
                                 │
            ┌────────────────────┴────────────────────┐
            ▼                                         ▼
   OpenUI <Renderer>                         parseProgram → expandAll
   Song header + live knobs                  NoteEvents on one Timeline
                                                      │
                                     ┌────────────────┼────────────────┐
                                     ▼                ▼                ▼
                              Tone.js audio    falling-notes canvas   MIDI export
```

- `src/lang`: the OpenUI component library (`Song`, `Knob`, `Toggle`, `DrumPattern`, `Chord`, `Note`), the streaming parser adapter and the prompts.
- `src/music`: pitch maths, expanding chords and drum patterns into events, and the `Timeline` (seamless per-bar rewrites, hold-filler when the AI falls behind).
- `src/audio`: the Tone.js engine. Audio and drawing read the same Transport clock, so notes land exactly when they sound.
- `src/view`: the canvas stage (61-key keyboard C2 to C7, plus drum pads).
- `src/levers`: knobs map onto tempo, loudness, brightness, space, swing and density without the AI.
- `src/song`: the session that runs compose, rewrite and "keep going".
- `src/server`: OpenRouter streaming and the free-tier quota.

## Run it

```bash
npm install
cp .env.example .env.local   # then fill in your values
npm run dev
```

| Variable | Purpose |
|---|---|
| `OPENROUTER_API_KEY` | Server-side key for the free tier. Never sent to the browser. |
| `SUITCASE_MODEL` | OpenRouter model id. Falls back to `DEFAULT_MODEL` in `src/server/openrouter.ts`. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Free-tier counters. Without them the free tier is unlimited in development and closed in production. |
| `FREE_TIER_DAILY_USD` | Global daily spend cap for the free tier (default 5). |

Free tier: 3 songs and 15 knob rewrites per visitor per day ("keep going" counts as a rewrite). After that, visitors paste their own OpenRouter key. It stays in their browser and is sent per request, never stored or logged on the server.

## Scripts

- `npm test`: Vitest suite.
- `npm run build`: production build.
- `npm run gen:spec`: regenerate `src/lang/openui.spec.json` after changing the component library.
- `npx tsx scripts/bench-models.ts <model...>`: compare OpenRouter models on speed and OpenUI Lang quality (see `docs/model-benchmark.md`).

## Export to Suno

"Export for Suno" downloads one `.mid` file with a track per instrument (drums on channel 10). Tempo and loudness follow the knobs. In Suno, open Create → + → MIDI and drop the file in (Suno Pro or Premier).

## Credits

Piano, acoustic guitar and electric bass samples come from [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments) by Nicholas Brosowsky (CC BY 3.0). See `public/samples/CREDITS.md`. Drums are synthesized with [Tone.js](https://tonejs.github.io/).
