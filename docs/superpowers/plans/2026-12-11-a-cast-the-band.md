# Plan A: The Band Dresses for the Song

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The AI picks an instrument for each of the four players to suit the prompt, and the listener can swap them, direct them or sit them out by touching them.

**Architecture:** The four `Instrument` ids (`piano`, `guitar`, `bass`, `drums`) stay as they are and now mean *chairs*: melody, chords, bass, drums. A new `Sound` says what the player in a chair holds. The current cast lives in one zustand store that the audio engine, the room, the desk and the AI request all read. Sitting out travels in `MixState`, so `performed()` applies it everywhere at once.

**Tech Stack:** As today (Next.js 16.5, React 19, Tone.js 15, zustand 5, Zod 4, OpenUI react-lang 1.3, Vitest 5). No new runtime libraries.

**Spec:** `docs/superpowers/specs/2026-12-11-cast-tapes-desk-design.md`, sections 6 and 9

## Global Constraints

- Branch: `feat/cast-the-band`, from `main`. There is no development branch, so ask the owner before opening a pull request against `main`.
- `Instrument` ids, note colours and positions in the room never change.
- Sound names, exactly: `upright piano`, `music box`, `violin`, `acoustic guitar`, `electric guitar`, `harp`, `electric bass`, `upright bass`, `synth bass`, `drum kit`, `brushes`, `drum machine`.
- Swapping a sound and sitting out never call the AI. Busier and Simpler do, after the same 600 ms wait as a knob.
- The music never stops or goes silent because a sound is loading.
- All new recordings together: under 2 MB. New Tone.js nodes always get an explicit `context` (plan B renders offline while the song plays).
- Everything on screen reads `engine.nowBeat()`. 60 fps while playing.
- Text at least 4.5:1, handwriting never under 14px, works from the keyboard, honours `prefers-reduced-motion`.
- Sizes to check: 1280×760, 844×390, 390×844.
- Never open `.env*` files. Read `node_modules/next/dist/docs/` before using a Next.js API.
- Each task ends with `npm test`, `npm run lint` and `npx tsc --noEmit` passing, then a commit.

## Review Focus

1. **The AI casts badly:** an unknown sound, two for one chair, or none. The song still plays; the last valid one wins and the rest stay at the default. Test: Task 2.
2. **A sound is picked while it is still downloading, or its download fails.** The old sound plays on. Test: Task 3.
3. **The listener changes their mind quickly (A, B, A).** The last choice wins, even if B finishes loading later. Test: Task 3.
4. **Everyone sits out.** The room goes quiet, the song goes on being written, and bringing one back is heard at once. Tests: Tasks 1 and 3.
5. **A new song after hand-picking a band.** Nothing from the old song carries over. Test: Task 2.

---

## File Structure

```
src/
  band/sounds.ts         pure: the twelve sounds, their chairs, MIDI numbers, defaults
  band/bandStore.ts      zustand: who plays what, who sits out, busier/simpler
  audio/samples.ts       which recordings each sound needs; loads them into buffers
  audio/voices.ts        builds one playable voice for a sound
  audio/engine.ts        uses voices; setCast()
  lang/library.tsx       + Player component
  lang/parse.ts          + players
  lang/prompt.ts         casting instructions, band in the request
  room/art/index.ts      which drawing and strings belong to each sound
  room/art/{MusicBox,Violin,ElectricGuitar,Harp,UprightBass,SynthBass,DrumMachine}.tsx
  room/Players.tsx       tape labels on the glass and the note that opens
  midi/export.ts         instrument names and numbers
scripts/fetch-samples.sh cuts the recordings down
public/samples/{violin,electric-guitar,harp,upright-bass}/
```

---

### Task 1: The twelve sounds and who plays them

**Files:** Create `src/band/sounds.ts`, `src/band/bandStore.ts` and a test for each. Modify `src/music/types.ts`, `src/levers/levers.ts`, `src/levers/trimStore.ts`, `src/levers/levers.test.ts`.

**Interfaces — Produces:**

```ts
// band/sounds.ts (no React, no Tone: the server imports it)
export const SOUND_NAMES = ["upright piano", "music box", "violin", "acoustic guitar", "electric guitar", "harp",
  "electric bass", "upright bass", "synth bass", "drum kit", "brushes", "drum machine"] as const;
export type Sound = (typeof SOUND_NAMES)[number];
export type Cast = Record<Instrument, Sound>;
export const DEFAULT_CAST: Cast; // upright piano, acoustic guitar, electric bass, drum kit
export const CHAIR_NAMES: Record<Instrument, string>; // piano: "melody", guitar: "chords", bass: "bass", drums: "drums"
export function chairOf(sound: Sound): Instrument;
export function soundsFor(chair: Instrument): Sound[]; // default first
export function gmProgram(sound: Sound): number;
export function castFrom(sounds: Sound[]): Cast; // the last one named for a chair wins; others default

// band/bandStore.ts
export type PlayerNote = "busier" | "simpler";
export type BandNotes = Partial<Record<Instrument, PlayerNote>>;
interface BandState {
  cast: Cast;
  out: readonly Instrument[];
  notes: BandNotes;
  setCast(cast: Cast): void;
  setSound(sound: Sound): void;                              // into its own chair
  setNote(chair: Instrument, note: PlayerNote | null): void;
  setOut(chair: Instrument, out: boolean): void;
  load(state: { cast: Cast; out: readonly Instrument[]; notes: BandNotes }): void;
  reset(): void;
}
export const useBandStore: UseBoundStore<StoreApi<BandState>>;

// music/types.ts: MixState gains
  /** Players sitting out. */
  out: readonly Instrument[];
```

General MIDI numbers, counted from 0, in the order of `SOUND_NAMES`: 0, 10, 40, 25, 27, 46, 33, 32, 38, 0, 40, 25.

- [ ] **Step 1: Write the failing tests**

```ts
// sounds.test.ts
it("gives every chair three sounds, its default first", () => {
  expect(INSTRUMENTS.map((c) => soundsFor(c).length)).toEqual([3, 3, 3, 3]);
  for (const c of INSTRUMENTS) expect(soundsFor(c)[0]).toBe(DEFAULT_CAST[c]);
});
it("casts the last sound named for a chair and leaves the others at their default", () => {
  expect(castFrom(["violin", "harp", "music box"])).toEqual({ ...DEFAULT_CAST, piano: "music box", guitar: "harp" });
  expect(castFrom([])).toEqual(DEFAULT_CAST);
});
// levers.test.ts
it("drops the notes of a player who sits out, and only theirs", () => {
  const mix = { ...NEUTRAL_MIX, out: ["bass"] as const };
  expect(performed(ev("bass", 40, 0), mix)).toBeNull();
  expect(performed(ev("piano", 69, 0), mix)).not.toBeNull();
});
```
  In `bandStore.test.ts`: `setSound("violin")` changes only `cast.piano`. `setOut("drums", true)` twice leaves one entry. `setNote("bass", null)` removes the key. `reset()` gives the defaults with empty `out` and `notes`. With the bass sitting out, `deskMix().out` is `["bass"]`.

- [ ] **Step 2: Run them, see them fail.** `npx vitest run src/band src/levers`. Expected: "Cannot find module './sounds'".
- [ ] **Step 3: Implement.** `applyLevers` returns `out: []`. `deskMix()` and `useDeskMix()` add `out` from the band store. `performed` checks `mix.out.includes(e.instrument)` first.
- [ ] **Step 4: Run all checks.** Any `MixState` written by hand in existing tests gets `out: []`.
- [ ] **Step 5: Commit.** `feat: twelve sounds for four players, and a player can sit out`

---

### Task 2: The AI casts the band

**Files:** Modify `src/lang/library.tsx`, `src/lang/openui.spec.json` (generated), `src/lang/parse.ts`, `src/lang/prompt.ts`, `src/song/session.ts`, `src/app/globals.css`, `scripts/bench-live.ts`, and the tests beside them.

**Interfaces:**
- Consumes: everything from Task 1.
- Produces:
  - OpenUI component `Player(sound)`, with `sound: z.enum(SOUND_NAMES)`, allowed in the same array as `Knob` and `Toggle`. The `Song` prop keeps the name `knobs`.
  - `ParsedProgram.players: Sound[]`, in writing order
  - `ComposeRequest.band?: { sound: Sound; note?: PlayerNote }[]` (at most 4)
  - `SongSession.bandChanged(): void`, to be called after a player's note changes

- [ ] **Step 1: Write the failing tests**

```ts
// parse.test.ts
it("reads who plays, and skips a player it does not know", () => {
  const p = parseProgram('root = Song("t", 90, "C", "major", 2, [Player("violin"), Player("kazoo"), Player("brushes"), Knob("hope", "tempo:+", 50)], [])\n', true);
  expect(p.players).toEqual(["violin", "brushes"]);
  expect(p.knobs).toHaveLength(1);
});
// prompt.test.ts
it("tells the AI what every player is holding and what they were asked", () => {
  const user = userText({ ...section, band: [{ sound: "violin", note: "simpler" }, { sound: "harp" }, { sound: "upright bass" }, { sound: "brushes" }] });
  expect(user).toContain("- melody: violin (the listener asked this player to play simpler)");
  expect(user).toContain("- drums: brushes");
});
```
  In `session.test.ts`:
  - An opening with `Player("music box"), Player("harp")` sets those two chairs before `engine.play` is called, and leaves bass and drums at their default.
  - A second `compose()` whose answer names no players goes back to `DEFAULT_CAST`, with no `out` and no `notes`, even after `setSound`, `setOut` and `setNote` by hand.
  - Every `next` request carries `band` for the four chairs in the order melody, chords, bass, drums.
  - `setNote("bass", "busier")` then `bandChanged()` asks for the coming bars again after 600 ms. Calling `bandChanged()` again with nothing changed asks for nothing.
  - A `Player` in a `next` answer changes nothing (plan C opens that door).

- [ ] **Step 2: Run them, see them fail.** `npx vitest run src/lang src/song`
- [ ] **Step 3: Implement the component and the parser.**
  - `Song` splits its first array by `typeName` (the elements arrive as plain nodes with `typeName`). Players go in `<p className="song-band">` under the key and tempo, in handwriting with " · " between them. Knobs and toggles stay in the knob row.
  - `Player` draws the name of the sound *now* in its chair, from `useBandStore`, so a swap shows at once.
  - In `session.ts`, `begin()` resets the band store, and `absorb()` calls `setCast(castFrom(program.players))` in the same place and under the same condition as `setKnobs`.
  - `knobKey` becomes a key over knob values and band notes, so `knobReleased()` and `bandChanged()` share one path.
  - Run `npm run gen:spec`.
- [ ] **Step 4: Change the instructions in `prompt.ts`.**
  - Writing order, step 2: `When you open a song: first the band, one Player for each of the four chairs, chosen for this feeling. Then 2 to 4 Knob or Toggle controls named after feelings in the prompt …` (the rest stays).
  - New rules, word for word:
    - `Cast the band for the feeling. Melody: upright piano, music box or violin. Chords: acoustic guitar, electric guitar or harp. Bass: electric bass, upright bass or synth bass. Drums: drum kit, brushes or drum machine. Choose the usual piano, acoustic guitar, electric bass and drum kit only when nothing else fits better.`
    - `Note("piano", ...) is the melody player and Chord(...) the chords player, whatever they hold. Write for what they hold: long lines for a violin, short light notes for a music box, strummed chords for a harp, few hits for brushes.`
  - The opening example gets `Player("upright piano"), Player("acoustic guitar"), Player("upright bass"), Player("brushes")`.
  - Later requests get a `The band right now:` block after the controls.
- [ ] **Step 5: Run all checks.** Then, if `OPENROUTER_API_KEY` is already set in the shell, run `npx tsx scripts/bench-live.ts`, which now also prints the cast. Expected: three prompts give at least three different casts, no parse errors, and a median within 15% of the 1.2 s in `docs/model-benchmark.md`. If the key isn't set, say so and check the same through `npm run dev`, which prints the answers. Write the result in `docs/model-benchmark.md`.
- [ ] **Step 6: Commit.** `feat: the AI casts the band for the prompt`

---

### Task 3: Eight new sounds

**Files:** Create `scripts/fetch-samples.sh`, `src/audio/samples.ts`, `src/audio/voices.ts`, `src/audio/voices.test.ts`, `public/samples/{violin,electric-guitar,harp,upright-bass}/*.mp3`. Modify `src/audio/engine.ts`, `src/audio/engine.test.ts`, `public/samples/CREDITS.md`, `src/app/components/SuitcaseApp.tsx` and its test's mock engine.

**Interfaces:**
- Consumes: `Sound`, `Cast`, `useBandStore`.
- Produces:

```ts
// audio/samples.ts
export type SampleSet = Record<string, ToneAudioBuffer>; // keyed by note name
export function needsSamples(sound: Sound): boolean;
export function loadSamples(tone: ToneModule, sound: Sound): Promise<SampleSet>; // rejects if a file fails

// audio/voices.ts
export interface Voice {
  play(midi: number, when: number, durationSec: number, velocity: number): void; // never throws
  releaseAll(): void;
}
export function createVoice(tone: ToneModule, context: BaseContext, sound: Sound, samples: SampleSet | null, output: ToneAudioNode): Voice;
/** filter -> reverb -> volume -> limiter -> the context's destination */
export interface Rack { input: ToneAudioNode; ready: Promise<void>; setMix(mix: MixState, rampSec: number): void }
export function createRack(tone: ToneModule, context: BaseContext, mix: MixState): Rack;

// AudioEngine
setCast(cast: Cast): void;
samples(sound: Sound): Promise<SampleSet | null>; // cached; null for synthesised sounds
```

- [ ] **Step 1: Fetch and cut the recordings.** `scripts/fetch-samples.sh` downloads from `https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/master/samples/<folder>/<note>.mp3` into a temporary folder, then writes mono 96 kbps files with the last 0.3 s faded out. ffmpeg isn't installed here: the script puts `ffmpeg-static` in that temporary folder with `npm i --prefix`, never in the project.

| Sound | Folder | Length | Notes |
|---|---|---|---|
| violin | `violin` | 5 s | C4 G4 C5 G5 C6 |
| electric guitar | `guitar-electric` | 4 s | C3 Ds3 Fs3 A3 C4 Ds4 Fs4 A4 C5 |
| harp | `harp` | 5 s | C3 E3 G3 B3 D4 F4 A4 C5 |
| upright bass | `contrabass` | 5 s | Fs1 As1 D2 Fs2 A2 Cs3 E3 Gs3 |

  Expected: 30 files, and `du -ch` of the four folders under 2 MB. Add them to `CREDITS.md`, saying they were shortened and re-encoded, as CC BY asks.

- [ ] **Step 2: Write the failing tests.** The fake Tone in `engine.test.ts` also needs `ToneAudioBuffers`, `PolySynth`, `FMSynth`, `MonoSynth` and `Synth`.
  - `voices`: for each of the twelve sounds, `createVoice(...).play(60, 1, 0.5, 0.7)` triggers at least one node and doesn't throw. Drum sounds trigger a different node for 36, 38 and 42. `play` swallows an error thrown by a node.
  - `engine`: after `setCast({ ...DEFAULT_CAST, piano: "violin" })` with the violin loaded, the next piano note goes to the violin. With it still loading, the note goes to the piano, and notes go to the violin once it has loaded.
  - `engine`: violin (slow), then music box: when the violin finishes loading, the music box still plays.
  - `engine`: a violin that fails to load leaves the piano playing, with no unhandled rejection.
  - `engine`: `setMix` with `out: ["guitar"]` calls `releaseAll()` on the guitar voice, plays no guitar notes, and plays the next one after `out: []`. This includes notes that arrive late: `tick()` sends late notes through `performed()` too.
- [ ] **Step 3: Run them, see them fail.** `npx vitest run src/audio`
- [ ] **Step 4: Implement.** Move the current synths, sample list and effects chain out of `engine.ts` with their settings unchanged. `preload()` still waits only for the default cast; the other four recordings load afterwards, in the background. Starting points for the synthesised sounds:

| Sound | Built from |
|---|---|
| music box | `PolySynth(FMSynth)`: harmonicity 4, modulationIndex 1.2, envelope 0.001 / 1.4 / 0 / 1.2, modulation decay 0.15, −8 dB |
| synth bass | `MonoSynth`: sawtooth, envelope 0.01 / 0.25 / 0.5 / 0.15, filter from 90 Hz up 2.6 octaves, Q 2, −10 dB |
| brushes | kick: membrane, decay 0.2, −12 dB. Snare: pink noise, attack 0.02, decay 0.22, −18 dB. Hat: white noise above 7 kHz, decay 0.07, −28 dB |
| drum machine | kick: membrane, pitchDecay 0.08, octaves 8, decay 0.9, −3 dB. Snare: white noise, decay 0.2, −16 dB, plus a 185 Hz triangle, decay 0.1. Hat: metal, decay 0.035, resonance 8000, −27 dB |

- [ ] **Step 5: Connect it.** `SuitcaseApp` subscribes to the band store beside the knob and fader stores: a change of `cast` calls `engine.setCast`, a change of `out` calls `engine.setMix(deskMix())`.
- [ ] **Step 6: Run all checks.** In the browser, play a song and call `useBandStore.getState().setSound(...)` for all twelve through a temporary `window` hook, removed before committing. Listen for level: no sound clearly louder or quieter than the default in its chair.
- [ ] **Step 7: Commit.** `feat: eight new sounds, swapped without missing a note`

---

### Task 4: A room that can hold any instrument

**Files:** Create `src/room/art/index.ts`, `src/room/Room.test.tsx`. Modify `src/room/Room.tsx`, `src/room/art/{Layer,Bass,Guitar,Piano,Drums}.tsx`, `src/room/room.module.css`, `src/app/components/SuitcaseApp.tsx`.

**Interfaces — Produces:**

```ts
// room/art/index.ts
export interface StringLine { x: number; top: number; bottom: number }
export interface InstrumentArt { Art: ComponentType; strings?: StringLine[] }
export const ART: Record<Sound, InstrumentArt>;
// Room takes one more prop
cast: Cast
```

**The contract for a drawing.** It fills its chair's box and stands on the floor. Its moving parts are `Layer`s with these names, and any of them may be missing:

| Chair | Parts the room moves |
|---|---|
| melody | `piano-body` (sways), `piano-strings` (bow), `[data-key]` 60 to 84 (dip and light up) |
| chords | `guitar-body`, `guitar-strings` |
| bass | `bass-body`, `bass-strings` |
| drums | `kick`, `snare`, `hat` |

- [ ] **Step 1: Write the failing tests** in `Room.test.tsx`, with a fake clock and one animation frame:
  - Changing `cast` from `DEFAULT_CAST` to one with `piano: "violin"` replaces only the melody drawing (the guitar's DOM node is the same object before and after).
  - A frame with notes after a swap throws nothing for any of the twelve sounds.
  - With `mix.out` holding `bass`, the bass box has `data-out`, and no other has.
- [ ] **Step 2: Run them, see them fail.** `npx vitest run src/room`
- [ ] **Step 3: Implement.** `Room` looks up the moving parts again whenever `cast` changes and skips the missing ones. `pluck` takes `StringLine[]`. Until Task 5, the new sounds point at their chair's default drawing. `Layer` gets `preserveAspectRatio="xMidYMax meet"`. A new drawing is set down with the same short drop as a knob (320 ms), and not at all with reduced motion. `[data-out]` dims the drawing to 35% over 300 ms.
- [ ] **Step 4: Run all checks,** then compare a screenshot of the default band at 1280×760 with one from `main`. They should match.
- [ ] **Step 5: Commit.** `refactor: the room holds whichever instruments the band brought`

---

### Task 5: Seven drawings, then the owner looks and listens

**Files:** Create `src/room/art/{MusicBox,Violin,ElectricGuitar,Harp,UprightBass,SynthBass,DrumMachine}.tsx`. Modify `src/room/art/Drums.tsx`, `src/room/art/index.ts`, `src/room/Room.test.tsx`.

Use the existing helpers (`Ink`, `Baked`, `Layer`, `ellipse`, `rect`) and the look of the four drawings already there: flat colour slightly off its ink outline, no gradients, outlines 4 to 6 wide. The body is in the player's colour: honey melody, teal chords, plum bass, coral drums. Every `Baked` id is unique.

| Drawing | What it is | Moving parts |
|---|---|---|
| Music box | An open wooden box on a small table, brass cylinder, a comb of 25 teeth | the teeth are `[data-key]` 60 to 84 |
| Violin | On a wooden stand, bow hanging beside it | body, 4 strings |
| Electric guitar | Solid body with two pickups, on a stand, small amp behind | body, 6 strings |
| Harp | Tall frame with a curved neck and a carved foot | body, 12 strings of different lengths |
| Upright bass | Big body with f-holes, long neck, on its spike, leaning on a stool | body, 4 strings |
| Synth bass | Small keyboard with big dials on a crossed stand, lead running to the amp | body |
| Drum machine | Box with three large pads and a row of step lights, on a stand | the pads are `kick`, `snare`, `hat` |
| Brushes | Today's kit with a `brushes` prop: two wire brushes across the snare, cream shells | as the kit |

Notes fly out of fixed spots (`spotOf` in `src/view/geometry.ts`), so something has to be drawn there. From the centre and the foot of the box: melody 0% across, 43% up; chords 4% right, 30% up; bass 18% right, 27% up; kick 0%, 27% up; snare 26% left, 39% up; hat 36% left, 59% up.

- [ ] **Step 1: Write the failing test.** For each sound, the rendered art has only part names from its chair's row in Task 4, has as many string paths as its `strings`, and no two sounds share a `Baked` id.
- [ ] **Step 2: Run it, see it fail.** `npx vitest run src/room`
- [ ] **Step 3: Draw them,** looking at each in the browser at 1280×760 beside the others before starting the next.
- [ ] **Step 4: Run all checks.** With each new instrument playing, frames stay under 16.7 ms on this machine.
- [ ] **Step 5: Commit.** `feat: eight new instruments in the room`
- [ ] **Step 6: HARD STOP.** Show the owner one picture of each new instrument in the room, and have them listen to each in the running app. They decide per instrument: keep, adjust or leave out. One that is left out is removed from `SOUND_NAMES` and the prompt, and the tests follow. Don't start Task 6 without their answer.

---

### Task 6: Touch a player to change them

**Files:** Create `src/room/Players.tsx`, `src/room/players.module.css`, `src/room/Players.test.tsx`. Modify `src/app/components/SuitcaseApp.tsx` and its test.

**Interfaces:**
- Consumes: `useBandStore`, `soundsFor`, `CHAIR_NAMES`, `session.bandChanged()`.
- Produces: `Players({ onNote }: { onNote(): void })`, drawn over the notes inside the glass whenever there is a song header.

Copy, exactly:

| Where | Text |
|---|---|
| Label at the player's feet | the sound's name, or `sitting out` |
| Accessible name of the label | `Change the melody player: upright piano` (chair and sound of that player) |
| Heading of the note | `Melody`, `Chords`, `Bass`, `Drums` |
| Choices | the three sound names, as radio buttons in a group named `Instrument` |
| Directions | `Busier`, `Simpler` (pressing the active one again turns it off) |
| Sitting out | `Sit this one out`, as a switch |

- [ ] **Step 1: Write the failing tests**
  - Choosing `violin` in the melody note changes the store and the label, and doesn't call `onNote`.
  - `Busier` sets the note and calls `onNote` once. Pressing it again clears it and calls `onNote` again. `Simpler` replaces `Busier`.
  - `Sit this one out` puts the player in `out` and the label reads `sitting out`; the sound stays chosen.
  - In `SuitcaseApp.test.tsx`: no labels before a song; after one starts, sitting the drums out reaches `engine.mix.out` and the number of AI requests doesn't change.
- [ ] **Step 2: Run them, see them fail.** `npx vitest run src/room src/app`
- [ ] **Step 3: Implement.** Labels are real buttons, placed with the same `left` values as the instruments in `room.module.css`, at least 44px tall to the touch on phones. The note is a native `popover="auto"` anchored above its label, centred over the glass where anchors aren't supported, so Escape and clicking away already work. The note is paper, like the key dialog.
- [ ] **Step 4: Run all checks.** In the browser at all three sizes: labels don't cover the keyboard or each other, the note stays on screen, and the whole thing works with Tab, arrows, Enter and Escape.
- [ ] **Step 5: Commit.** `feat: touch a player to swap, direct or rest them`

---

### Task 7: Export, words and a last look

**Files:** Modify `src/midi/export.ts`, `src/midi/export.test.ts`, `src/app/components/SuitcaseApp.tsx`, `src/app/layout.tsx`, `README.md`.

**Interfaces — Produces:** `exportMidi(events, header, mix, cast: Cast = DEFAULT_CAST): Uint8Array`

- [ ] **Step 1: Write the failing test**

```ts
it("says which instrument plays each track", () => {
  const cast = { ...DEFAULT_CAST, piano: "violin", guitar: "harp" } as const;
  const midi = new Midi(exportMidi(events, header, NEUTRAL_MIX, cast));
  expect(midi.tracks.map((t) => [t.name, t.instrument.number])).toEqual([["Violin", 40], ["Harp", 46], ["Electric bass", 33], ["Drum kit", 0]]);
});
it("leaves out a player who sits out", () => {
  const midi = new Midi(exportMidi(events, header, { ...NEUTRAL_MIX, out: ["bass"] }));
  expect(midi.tracks.map((t) => t.name)).not.toContain("Electric bass");
});
```
  The existing test for track names changes to the new names.
- [ ] **Step 2: Run it, see it fail. Implement with `track.instrument.number`. Run all checks.**
- [ ] **Step 3: README.** Say that the AI casts the band and that you touch a player to change them. Update the MIDI paragraph and the credits.
- [ ] **Step 4: Play three songs in the browser** ("a lullaby in the snow", "a neon night drive", "a slow blues in an empty bar") at 1280×760, and one at each phone size. Check that the bands differ, names fit under the title, swaps are clean mid-phrase, and the console is quiet. Run `npm run build`.
- [ ] **Step 5: Commit.** `feat: MIDI tracks say which instrument played`
