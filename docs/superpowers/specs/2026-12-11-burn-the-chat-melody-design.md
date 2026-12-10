# Design: Suitcase — a band in your suitcase (Burn the Chat entry)

Date: 2026-12-11 · Status: approved 2026-12-11 · Name: **Suitcase**, always shown with the tagline "a band in your suitcase"

Notes marked **[call]** are Claude's proposals. The owner can change any of them.

## 1. Intent and the why

You type a feeling ("a sad, lonely melody that will make me sad"). The AI composes it **live**. Notes fall from the top of the screen onto a piano at the bottom, in the style of falling-note piano videos, and play as they land. The music starts while the AI is still writing. Alongside the notes, the AI builds **controls made for that prompt**, such as knobs called "loneliness" or "let it resolve hopefully". Turning one reshapes the music while it plays. When it sounds right, you export a MIDI file and drop it into Suno, which has accepted MIDI in Create since Nov 4, 2026 (Pro/Premier plans only). Suno then turns your sketch into a full song.

**The problem it solves:** with today's prompt-to-song tools, you can't preview or steer the melody you're about to get. This app gives you a cheap, fast, hands-on sketch of the song that actually carries through to the final track.

**Why now:** this is an entry for OpenUI's **Burn the Chat** buildathon, Application track. Submissions close **Dec 20, 2026, 11:59 PM PT**.

**Why it fits the theme:** the AI answers with an instrument and its controls, not with text. You change the music by turning knobs, not by typing follow-up messages.

## 2. Prior art (from research on Dec 11)

- **Lacuna MIDI Agent:** writes a melody note by note into a piano roll. You change it by chatting with it. Exports .mid.
- **good-composer** (open source): streams notes from an LLM into a piano roll and plays them as they arrive.
- Many "text to MIDI" sites.

**What this app does that they don't:** controls the AI generates for each prompt, so you don't refine by chatting; the falling-notes show with a whole band; and the sketch carries straight through to Suno.

## 3. Goals

1. Prompt in, music playing within about 2 seconds, with notes falling and landing exactly in time with the sound.
2. Four parts: **melody (piano)**, **guitar chords**, **bass** and **drums**, all shown on one keyboard (Plan A).
3. Knobs and dials the AI writes for each prompt. Turning one changes the sound instantly. Letting go makes the AI rewrite the upcoming bars.
4. Export one MIDI file with a track per instrument, ready for Suno.
5. A public link judges can try: a few free songs, then visitors bring their own OpenRouter key.
6. A polished ~1-minute demo video, including the Suno handoff.

## 4. Non-goals (v1)

- Generating audio ourselves (that's Suno's job), plus lyrics and vocals
- Accounts, logins, saved song galleries
- Dragging individual notes by hand (stretch goal, only if time allows)
- Plan B (separate guitar fretboard and drum kit). This is a stretch goal, attempted only if Plan A is finished and polished by about Dec 17
- Phone-first design. Desktop is the demo target, and phones should work in landscape **[call]**

## 5. Anti-goals: failure even if it technically works

- **It looks like a chat app.** No message history and no reply box for changing the music. The only text input is the first prompt.
- **Notes land out of time with the sound.** A note visibly hitting a key late breaks the whole effect.
- **Playback stalls** because the AI can't keep up.
- **A surprise bill** from the public link.
- **OpenUI feels bolted on.** The model has to answer in OpenUI Lang. That's a buildathon requirement, and judges look for it.

## 6. Constraints

- **Buildathon rules:** OpenUI must be in the loop (the model answers in OpenUI Lang), and the UI must render while the answer streams in. You submit a ~1-minute demo video, a link to try it and a link to the code. The entry only counts once it's posted publicly on X or LinkedIn tagging @openuidev.
- **Model:** any model through **OpenRouter**, chosen by measured speed (TPS, time to first token) and by how well it writes OpenUI Lang. OUI-1 and the buildathon's Nebius credits ($100) are worth including in the comparison.
- **Speed budget:** a full four-part band at 120 BPM, written note by note, would need about 300+ tokens/sec. The output format below brings that down to roughly 60–100 tokens/sec.
- **Time:** 9 days, building solo with AI help.

## 7. Approaches considered

How the streamed notes reach the screen:

1. **Invisible note components + one canvas (CHOSEN).** Each `Note` is a real OpenUI component that draws nothing. It registers itself on a shared timeline. A single canvas draws all falling notes at 60fps, and audio plays from that same timeline, so sight and sound can't drift apart. Knobs are normal visible OpenUI components. *Trade-off:* the canvas drawing has to be built by hand.
2. **Every note is a real page element animated with CSS.** This is the "purest" OpenUI, but hundreds of glowing moving elements stutter, and keeping CSS in time with audio is unreliable. Rejected because it breaks the sync anti-goal.
3. **Notes in a separate simple format, OpenUI only for knobs.** Easiest to parse, but the model has to mix two formats in one answer, which fails more often. It also weakens "OpenUI is the format the model answers in." Rejected because of the buildathon requirement.

## 8. The design

### 8.1 What the owner decided

- The **piano/keyboard is a fixed part of the app**, not generated by the AI. The **AI generates the notes and the controls**.
- **Falling notes** onto a keyboard at the bottom. Music **plays while notes are still being written**.
- **Plan A:** all four parts on one keyboard, color-coded by instrument, with a small row of drum pads beside the keyboard. Every note carries an instrument label, so Plan B later only changes the drawing.
- **Knobs work both ways (option 3):** instant sound changes while turning, then an AI rewrite of upcoming bars on release.
- **OpenRouter** for the model.
- **Application track** with a public link: a few free songs, then visitors bring their own key.
- **Approach 1** (invisible note components + canvas).

### 8.2 The AI's output format: OpenUI component library [call]

The model writes OpenUI Lang using only these components. Times are in beats from the start of the song, in 4/4.

| Component | Purpose | Key props |
|---|---|---|
| `Song` | header, written first | `title`, `bpm`, `key`, `scale`, `bars` (default 8) |
| `Knob` / `Toggle` | prompt-specific controls (visible) | `label` (e.g. "loneliness"), `value`, `min`, `max`, `levers` (see 8.4) |
| `DrumPattern` | one bar of drums, repeatable | `kick`, `snare`, `hat` as 16-step strings like `"x...x..."`, `fromBar`, `repeat` |
| `Chord` | a guitar chord (one item, not 3 notes) | `symbol` ("Am7"), `bar`, `beat`, `length`, `strum` |
| `Note` | a single note (melody and bass) | `instrument` (`piano`/`bass`), `pitch` ("A4"), `start`, `length`, `velocity` |

**Writing order** (the system prompt asks for this): `Song`, then knobs, then drums, then chords, then bass, then melody. A groove is playing within about the first second, and the melody, the part people watch, gets written on top of it. Generated with OpenUI's `defineComponent` / `createLibrary` and the system prompt helpers it provides.

### 8.3 Timeline, audio and the falling-notes view

- **The timeline** is one shared store of scheduled events, with time in beats. It's the single source of truth for drawing, audio and MIDI export. Chords and drum patterns are expanded into individual events here.
- **Audio:** Tone.js with recorded instrument sounds for piano, clean/acoustic guitar, bass and a drum kit, scheduled against Tone's Transport. **[call]**
- **Playback starts** once about the first bar is on the timeline. The fall height covers about 3–4 seconds of look-ahead, so newly written notes appear at the top and visibly fall. **[call]**
- **Canvas 2D view:** a keyboard of about 61 keys at the bottom (wider notes on video than 88 keys) **[call]**, with keys lighting up on hit. Notes are colored by instrument. Drum pads sit beside the keyboard and drum hits fall onto them. Glow and hit effects go in here. Switch to WebGL only if the effects need it.
- **If the AI falls behind playback:** hold the last chord or let the drums keep looping until notes arrive. Never stop dead. **[call]**
- **Look:** a dark stage with glowing falling notes, in the spirit of falling-note piano videos, but with our own visual identity (no copying any channel's branding). Exact styling is left to the builder.

### 8.4 Knobs

- **Instant layer (local, no AI):** each knob's `levers` maps it onto settings the app understands without the AI: `tempo`, `loudness`, `brightness` (filter), `space` (reverb), `swing`, `density` (thin out the hi-hats and ghost notes). The AI picks which levers each knob pulls and in which direction. For example, loneliness up means slower, quieter, darker, more space and sparser. **[call on the lever list]**
- **Rewrite layer (AI):** after the knob is released (~600 ms debounce), send the AI the original prompt, the song header, the current knob values and the bars already played. Ask it for new OpenUI Lang from the next bar boundary after the playhead onward.
- **Seamless swap:** old notes stay in place until replacement notes for that bar arrive, then old notes fade out and new ones fall in. If the rewrite is slow, the old music just keeps playing. **[call]**
- Rewrites must not create a chat history in the UI.

### 8.5 Length and continuation

8 bars by default. A **"keep going"** button asks the AI to continue from the end with the same knobs. **[call]**

### 8.6 MIDI export → Suno

`@tonejs/midi` writes one .mid file with one track per instrument (drums on channel 10), plus tempo and key. Shown as an "Export for Suno" button with a short how-to. **[call]**

### 8.7 Hosting, model access and the free tier

- **Next.js on Vercel.** One server route streams from OpenRouter, so the OpenRouter key never reaches the browser. **[call]**
- **Free tier:** 3 songs and 15 knob rewrites per visitor per day, identified by IP plus a cookie, counted in Upstash Redis. **[call on numbers]**
- **Global daily spending cap** on the free tier as a safety net. Once it's hit, everyone sees "bring your own key". **[call]**
- **Bring your own key:** the visitor pastes an OpenRouter key, which is kept in their browser and sent per request through the same route. It's never stored or logged on the server. **[call]**
- OpenRouter provider routing sorted by throughput, with the model chosen in the day-1 comparison.

### 8.8 Session behavior [call]

- **One song at a time.** A new prompt replaces the current song. There's no history list.
- **The knob set is fixed per song.** Rewrites return notes only, never new or changed knobs.
- **Export reflects what you hear,** including knob-adjusted tempo and loudness. Effects with no MIDI equivalent (reverb, brightness) are left out.
- **"Keep going" counts as a rewrite** toward the free-tier limit.

## 9. Schedule (Dec 11 → Dec 20) [call]

| Day | Work |
|---|---|
| Dec 11–12 | Model comparison (speed + OpenUI Lang quality); OpenUI library skeleton; notes streaming into a debug list. **Early risk check:** confirm the OpenUI renderer handles hundreds of streamed components that draw nothing. |
| Dec 13–14 | Timeline, Tone.js audio, falling-notes canvas, piano only |
| Dec 15 | All four parts (Plan A), drum pads, color coding |
| Dec 16 | Knobs: instant layer + AI rewrite with seamless swap |
| Dec 17 | MIDI export, free tier / bring-your-own-key, deploy. **Plan B decision point.** |
| Dec 18–19 | Polish, effects, record demo with the Suno handoff |
| Dec 20 | Submit, post on X/LinkedIn tagging @openuidev. Buffer. |

## 10. Left to the builder

- Exact OpenUI Lang syntax and how the invisible components register on the timeline
- Prompt engineering for musical quality (scale-aware, phrase structure, no wrong notes)
- Visual styling, effects, fonts and colors within 8.3's direction
- Instrument sample choice, mixing levels
- Exact debounce, look-ahead and fall-time values
- Redis key scheme; error states (bad key, rate limit, OpenRouter down)

## 11. Risks

- **The OpenUI renderer may struggle with many streamed components.** Check this on day 1. Fallback: put a whole bar of notes in one `Bar` component so there are fewer components.
- **Musical quality from an LLM can be bland.** Mitigation: give the model the scale and key up front, use few-shot examples, and pick the model on quality as well as speed.
- **The Suno step needs a paid Suno plan** to record the demo. Everyone else gets the .mid download.
