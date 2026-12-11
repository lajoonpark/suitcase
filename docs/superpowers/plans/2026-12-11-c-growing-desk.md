# Plan C: The Desk Grows

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tell the band "make it rain" mid-song, and the AI builds a working "rain" control on the desk while the band plays on.

**Architecture:** The answer that already brings the next bars may also fill its controls array, but only when it is the first answer to something the listener just said. The session adopts those controls and players as soon as their line has streamed in, then rebuilds the desk's OpenUI program so OpenUI's own renderer draws them. Two new levers, `rain` and `crackle`, are synthesised layers beside the band.

**Tech Stack:** As today. No new runtime libraries.

**Spec:** `docs/superpowers/specs/2026-12-11-cast-tapes-desk-design.md`, sections 8 and 9

**Needs:** plan A (`Player`, `useBandStore`, `createRack`) and Task 1 of plan B (`songProgram`).

## Global Constraints

- Branch: `feat/growing-desk`, from `main` with plans A and B in it. Ask the owner before opening a pull request against `main`.
- At most **5** controls on the desk and **2** new ones per direction. The opening brings **2 to 3** (was 2 to 4).
- The opening's controls are never removed.
- New controls and player changes are taken only from an answer to a new direction. At any other time they are ignored.
- No extra AI request for a new control.
- `rain` and `crackle` are silent, and cost no processing, until a control asks for them. They get no fader.
- Nothing flashes. With reduced motion, rain on the window stands still.
- Every new Tone.js node gets an explicit `context`.
- Never open `.env*` files.
- Each task ends with `npm test`, `npm run lint` and `npx tsc --noEmit` passing, then a commit.

## Review Focus

1. **The answer with the new control breaks off and is asked for again.** One control appears, not two. Test: Task 3.
2. **Two directions in quick succession.** The second still gets its control, even though the first was never answered. Test: Task 3.
3. **The new control has the name of one already there, in other capitals.** Its setting changes and there is still one. Test: Task 3.
4. **A new control arrives while the listener is dragging a knob.** The drag isn't interrupted. Test: Task 4.
5. **A rain control stays turned up when the song ends or a new one starts.** It goes quiet with the band. Test: Task 2.

---

## File Structure

```
src/
  music/types.ts         Texture; MixState gains rain and crackle
  levers/levers.ts       rain and crackle as things a control can pull
  audio/textures.ts      the two sounds
  room/art/Backdrop.tsx  rain on the back window
  lang/prompt.ts         when and how to add a control
  levers/knobStore.ts    addKnobs()
  song/session.ts        adopts controls and players from an answer
```

---

### Task 1: Rain and crackle as levers

**Files:** Modify `src/music/types.ts`, `src/levers/levers.ts`, `src/levers/levers.test.ts`, `src/lang/library.tsx`, `src/lang/openui.spec.json` (generated).

**Interfaces — Produces:**

```ts
// music/types.ts
export type Texture = "rain" | "crackle";
export const TEXTURES: readonly Texture[];
export interface LeverPull { lever: Lever | Texture; dir: 1 | -1 }
export interface MixState { …; /** 0..1 */ rain: number; crackle: number }
// levers.ts
export function textureLevels(knobs: KnobSpec[]): Record<Texture, number>;
```

- [ ] **Step 1: Write the failing tests**

```ts
it("turns a rain control straight into rain, from nothing to full", () => {
  const at = (value: number) => applyLevers([k("rain", value, "rain:+")]).rain;
  expect([at(0), at(50), at(100)]).toEqual([0, 0.5, 1]);
  expect(applyLevers([k("dry", 100, "rain:-")]).rain).toBe(0);
  expect(applyLevers([k("storm", 80, "rain:+"), k("rain", 60, "rain:+")]).rain).toBe(1);
});
it("keeps textures away from the six faders", () => {
  expect(Object.keys(leverSums([k("rain", 100, "rain:+,space:+")]))).toEqual([...LEVERS]);
});
```
  Also: `NEUTRAL_MIX` has both at 0. `formatLevers(parseLevers("rain:+,brightness:-"))` gives the same string back.
- [ ] **Step 2: Run them, see them fail. Implement. Run `npm run gen:spec`.** The `levers` description lists `rain (rain on the window)` and `crackle (old vinyl)`, and says to use them only when the feeling really has rain or an old record in it.
- [ ] **Step 3: Run all checks and commit.** `feat: rain and crackle as things a control can pull`

---

### Task 2: Hear the rain, see it on the window

**Files:** Create `src/audio/textures.ts`, `src/audio/textures.test.ts`. Modify `src/audio/voices.ts` (the rack exposes its volume node as `bus`), `src/audio/engine.ts`, `src/audio/render.ts`, `src/room/art/Backdrop.tsx`, `src/room/Room.tsx`, `src/room/room.module.css`, and tests.

**Interfaces — Produces:**

```ts
// audio/textures.ts
export interface Textures { set(levels: Record<Texture, number>, rampSec: number): void; stop(): void }
export function createTextures(tone: ToneModule, context: BaseContext, output: ToneAudioNode): Textures;
```

- [ ] **Step 1: Write the failing tests**
  - Nothing is created before a level goes above 0. Setting rain to 0.5 starts one source; setting it again starts no second one; setting it to 0 ramps down.
  - `engine.stop()` and the end of a song silence both. Playing again brings back the level on the desk. A song without such a control never starts them.
  - `Room`: `mix.rain` 0.6 gives the window's rain layer opacity 0.6, and 0 gives 0.
- [ ] **Step 2: Run them, see them fail.** `npx vitest run src/audio src/room`
- [ ] **Step 3: Implement.** Starting points, to be tuned by ear:
  - Rain: pink noise between 400 Hz and 7 kHz, plus quiet brown noise under 300 Hz for the roof. Level follows `rain ** 1.5`, at its loudest clearly under the melody (about −20 dB).
  - Crackle: a 4-second buffer made once from a fixed random seed (about 12 clicks a second at mixed levels over faint hiss), looped.
  - Both go into `bus`, after the filter and the reverb, so turning brightness down doesn't muffle the rain. The audio file from plan B gets them too.
  - The window: thin pale streaks sliding down inside the two panes of `WindowLight`, one CSS-animated layer whose opacity is `mix.rain`. The animation is paused when that is 0.
- [ ] **Step 4: Run all checks,** then listen in the browser with a temporary control pulling `rain:+`, in a quiet song and a loud one. Check the frame time with the rain on.
- [ ] **Step 5: Commit.** `feat: rain on the window and crackle on the record`

---

### Task 3: The AI adds a control when you ask for something

**Files:** Modify `src/lang/prompt.ts`, `src/lang/prompt.test.ts`, `src/levers/knobStore.ts` and its test, `src/song/session.ts`, `src/song/session.test.ts`, `src/tape/tape.ts`, `src/tape/read.ts` and their tests, `src/app/components/SuitcaseApp.tsx`, `scripts/bench-live.ts`.

**Interfaces — Produces:**

```ts
// ComposeRequest
/** The direction has not been answered yet: this answer may change the desk and the band. */
fresh?: boolean;
// knobStore
export const MAX_CONTROLS = 5;
export const MAX_NEW_CONTROLS = 2;
interface KnobSpec { …; /** Added mid-song. */ added?: boolean }
addKnobs(knobs: KnobSpec[]): void;
// SharedTape.desk: which controls were added mid-song. Missing on older tapes.
added?: string[]; // at most 5 labels of at most 80 characters
// SongSession
/** Labels of the controls the latest direction brought. */
newControls: string[];
```

- [ ] **Step 1: Write the failing tests**
  - `addKnobs`: goes at the end, marked `added`. The same label in other capitals replaces the levers and value in place. With 5 on the desk, the oldest `added` one goes. With 5 and none added, nothing changes. Only the first 2 are taken.
  - `session`, where the answer to a direction opens with `[Knob("rain", "rain:+,brightness:-", 60)]`:
    - the knob is in the store, and in `session.source` as OpenUI Lang, as soon as that line has streamed and before any of its notes
    - only that request had `fresh: true`; the next section doesn't, and a knob in *its* answer is ignored
    - no extra request follows from the new knob's starting value
    - when the first answer breaks off after the knob and the second names it "rainfall", there is one new control
    - with a second direction given while the first is being written, the second's answer is `fresh` too and its knob arrives
    - `Player("violin")` in a fresh answer changes the band store, in one that isn't fresh it doesn't
  - a tape with five controls, two of them added, still makes room for a new one after it is loaded; a tape without `desk.added` still loads
  - `prompt`: a `fresh` request contains the direction and the instruction below, and not `an empty knobs array []`. Any other contains `an empty knobs array []`.
- [ ] **Step 2: Run them, see them fail.** `npx vitest run src/lang src/levers src/song`
- [ ] **Step 3: Implement in the session.** Number the directions. A section remembers the latest number when it starts and is `fresh` if that one is still unanswered. Finishing marks that number as answered, so one given meanwhile stays open. Controls are adopted at most once per number. After adopting, `source` is `songProgram(header, cast, knobs, [])`, and the settled key is taken again so the new value doesn't count as a turned knob.
- [ ] **Step 4: Change the instructions.**
  - The opening asks for `2 to 3` controls.
  - For a `fresh` request, the last line asks for the controls array like this, word for word: `In the first array put only what the listener's words call for. If they name something a new control would let them play with, write one Knob or Toggle for it, named in their words, and pull the levers that make it true. If they ask for a different instrument, write that Player. If neither, write []. Never repeat a control that is already there.`
  - A third example, after the two there are: bars 5 and 6 of "Empty Rooms" answering "make it rain", opening with `[Knob("rain", "rain:+,brightness:-", 60)]`. The test that counts two examples now counts three.
- [ ] **Step 5: The status line.** With new controls: `Heard: “make it rain”. Try the new knob.` With two: `Try the new controls.`
- [ ] **Step 6: Run all checks.** Then give the benchmark script these directions, one per song: "make it rain", "now make it hopeful", "faster", "swap the piano for a violin". Expected over 3 runs each: "make it rain" brings a control pulling `rain` every time, "swap the piano" changes the player every time, "faster" brings no control more often than not, no parse errors, and the median writing time stays within 15% of plan A's. If `OPENROUTER_API_KEY` isn't set in the shell, do the same by hand in `npm run dev` and say so. Write the results in `docs/model-benchmark.md`.
- [ ] **Step 7: Commit.** `feat: ask for something mid-song and the AI builds a control for it`

---

### Task 4: It lands on the desk, and a last look

**Files:** Modify `src/lang/controls.tsx`, `src/lang/controls.test.tsx`, `src/app/globals.css`, `README.md`.

- [ ] **Step 1: Write the failing tests**
  - A control whose `KnobSpec` is `added` has `data-new` on its `.control`; the others don't.
  - A drag on "loneliness" that began before a new control was added still changes "loneliness" afterwards, and the DOM node is the same one.
- [ ] **Step 2: Run them, see them fail. Implement.** `[data-new]` gets a mustard label. The set-down animation plays for the new control only. With five, the controls shrink to share the row at 1280×760; on upright phones they wrap two by two as now.
- [ ] **Step 3: Run all checks,** then in the browser at all three sizes, with five controls that have long names: nothing overlaps or is cut off.
- [ ] **Step 4: The whole story, once, as in the video.** Type a prompt; the band dresses for it; swap the piano for a music box; say "make it rain"; turn the rain knob up; take it home; open the link in a private window and carry it on. Note anything that feels slow or unclear, and fix it or tell the owner. Run `npm run build`.
- [ ] **Step 5: README.** Say that the desk grows while you talk to the band. Name the code that shows it: `SongSession.write()` and the `Player`, `Knob` and `Toggle` components.
- [ ] **Step 6: Commit.** `feat: new controls land on mustard tape`
