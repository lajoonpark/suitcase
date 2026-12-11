# Suitcase

*a band in your suitcase*

Type a feeling ("a sad, lonely melody that will make me sad"). An AI band makes it up as it plays: drums, chords, bass and a melody fly out of the instruments, land on the glass and sound when they reach the keyboard. It also builds knobs made for your prompt, like "loneliness" or "let it resolve hopefully". Turn one, or tell the band "now make it hopeful", and the bars that haven't been played yet follow. The song goes on until you end it. Then take it home: as a link, as audio, or as MIDI to turn into a full song in Suno.

**It really is live.** The song is not written first and played back. The AI writes two to four bars at a time, and the next ones are only asked for when the band is a few seconds away from needing them. The paper tape at the top prints the AI's own OpenUI Lang, character for character, as it streams in. See `check()` and `write()` in [`src/song/session.ts`](src/song/session.ts).

**The band dresses for the song.** The AI picks who plays before it writes a note: a music box and a harp for a lullaby, a synth bass and a drum machine for a night drive. Four players, twelve instruments. Touch one to swap what they play mid-song, set their volume, ask them for more or less, or have them sit this one out. Only "more or less" needs the AI; the rest is instant.

**The desk grows while you talk to the band.** Say "make it rain", "old vinyl", or "swap the piano for a violin" mid-song, and the AI puts a working control (on mustard tape) or new player straight into the next bars' answer with no extra request. Say "switch to EDM" and the whole desk follows: all four players pick instruments for that style, and a new set of controls takes the place of the old one. Rain and vinyl crackle are synthesized live in the browser, and rain streaks down the studio window. See `SongSession.write()` in [`src/song/session.ts`](src/song/session.ts) and the `Player`, `Knob` and `Toggle` components in [`src/lang/library.tsx`](src/lang/library.tsx).

**Songs don't get lost.** Every song puts itself on the tape shelf in your browser. Play it again for free, or pick it up where it stopped. Copy a link, and anyone can play your song, with your band and your knobs, and carry it on. A tape is the song written down as OpenUI Lang, the same language the AI answers in.

**You're in the studio with them.** You sit at the mixing desk and look through the glass at the band. Strings shake, drums jump and piano keys go down on the notes you hear, and the desk's needles follow each player. The light follows the song: warm lamps for most songs, blue moonlight for minor ones, more fog as you add space. It works on phones and from the keyboard.

Built for OpenUI's **Burn the Chat** buildathon (Application track). The model answers in [OpenUI Lang](https://openui.com/docs/openui-lang): the song header and knobs are visible OpenUI components, and every note is an OpenUI component that draws nothing and lands on a shared timeline instead.

## How it works

```
prompt ──► /api/compose ──► Nebius, or OpenRouter as fallback (streams OpenUI Lang)
                                 │
            ┌────────────────────┴────────────────────┐
            ▼                                         ▼
   OpenUI <Renderer>                         parseProgram → expandAll
   Song header, band, knobs                  NoteEvents on one Timeline
                                                      │
                                     ┌────────────────┼────────────────┐
                                     ▼                ▼                ▼
                              Tone.js audio    falling-notes canvas   tapes, WAV, MIDI
```

- `src/lang`: the OpenUI component library (`Song`, `Player`, `Knob`, `Toggle`, `DrumPattern`, `Chord`, `Note`), the streaming parser adapter and the prompts.
- `src/music`: pitch maths, expanding chords and drum patterns into events, putting wrong notes right, the small unevenness of hands, and the `Timeline` (seamless per-bar rewrites, hold-filler when the AI falls behind).
- `src/band`: the twelve instruments, and who holds which right now.
- `src/audio`: the Tone.js engine and its instruments, recorded and synthesized. Audio and drawing read the same Transport clock, so notes land exactly when they sound.
- `src/view`: the canvas stage (61-key keyboard C2 to C7, plus drum pads).
- `src/room`: the band behind the glass. Every moving part is worked out from the same timeline the audio plays.
- `src/desk`: the mixing desk, with its faders, needles and tape reels.
- `src/levers`: knobs and the six faders on the desk set tempo, loudness, brightness, space, swing and density without the AI.
- `src/song`: the session. It opens a song, writes the next bars just before they are needed, and follows knobs and directions.
- `src/tape`: writes a song down as OpenUI Lang and reads it back, the shelf in this browser, and links.
- `src/server`: Nebius and OpenRouter streaming, the daily limits and the shared tapes.

## Run it

```bash
npm install
cp .env.example .env.local   # then fill in your values
npm run dev
```

| Variable | Purpose |
|---|---|
| `NEBIUS_API_KEY` | Server-side Nebius Token Factory key, asked first. Never sent to the browser. |
| `NEBIUS_MODEL` | Nebius model id. Falls back to `NEBIUS_DEFAULT_MODEL` in `src/server/nebius.ts`. Nebius reports tokens rather than cost, so a model missing from `PRICES` there is counted at the dearest rate against `FREE_TIER_DAILY_USD`. |
| `OPENROUTER_API_KEY` | Server-side key for the fallback: used when Nebius has no key, or turns a request down or can't be reached before the song starts. The default model is free, but OpenRouter limits free models per key: see `docs/model-benchmark.md`. |
| `SUITCASE_MODEL` | OpenRouter model id. Falls back to `DEFAULT_MODEL` in `src/server/openrouter.ts`. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Daily limits and shared tapes. Without them, development has no limits and keeps links in memory. In production no new songs can be made and "Copy a link" says it isn't working; everything else does. |
| `FREE_TIER_DAILY_USD` | Daily spend cap for everyone together, in case a paid model is set (default 5). |

Each visitor gets 50 requests to the AI a day. Opening a song is one, and so is every 2 to 4 bars written after it.

## Scripts

- `npm test`: Vitest suite.
- `npm run build`: production build.
- `npm run gen:spec`: regenerate `src/lang/openui.spec.json` after changing the component library.
- `npx tsx scripts/bench-models.ts <model...>`: compare OpenRouter models on speed and OpenUI Lang quality (see `docs/model-benchmark.md`).
- `npx tsx scripts/bench-live.ts [model]`: check that a model writes sections faster than the band plays them.

## Take it home

- **Copy a link**: a snapshot of the song and the desk at `/t/<id>`, kept for a year. 30 a day per visitor, and they aren't listed anywhere. Whoever opens it also sees the words it was made from.
- **Audio file**: a 16-bit WAV of up to 10 minutes, with the desk as it is. It is made in your browser while the band plays on.
- **MIDI for Suno**: see below.

## Export to Suno

"MIDI for Suno" downloads one `.mid` file with a track per player, named after their instrument and set to its General MIDI sound (drums on channel 10). Tempo, loudness, density, swing and each player's volume are as you left them, and a player who sits out is left out. In Suno, open Create → + → MIDI and drop the file in (Suno Pro or Premier).

## Credits

The display type, also used for link pictures, is [Caprasimo](https://github.com/docrepair-fonts/caprasimo-fonts) (SIL Open Font License, see `assets/Caprasimo-OFL.txt`). The piano, violin, guitars, harp, electric bass and upright bass are recordings from [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments) by Nicholas Brosowsky (CC BY 3.0). See `public/samples/CREDITS.md`. The music box, the synth bass and all the drums are synthesized with [Tone.js](https://tonejs.github.io/).
