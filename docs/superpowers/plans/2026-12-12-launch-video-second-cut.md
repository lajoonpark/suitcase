# Launch video, second cut: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Re-film the launch video at about 80 s with the new opening caption, the cat hissing, and five rain asks that end in a storm indoors.

**Architecture:** The existing frame-by-frame pipeline in `video/` stays. `plan.mjs` gets the new timeline; `film.mjs` names takes by direction and can record missing ones from the live site with the clock stopped; `camera.js` also logs the studio's sounds and the storm; `sound-page.ts` plays them with `src/audio/effects.ts`.

**Tech Stack:** Playwright (headless Chromium), Tone.js offline rendering, ffmpeg-static.

**Spec:** `docs/superpowers/specs/2026-12-12-launch-video-design.md`

## Global Constraints

- Nothing in `src/` changes for the video. Everything lives in `video/`.
- Songs are the AI's own: every take is a real answer from the live site (`https://suitcase.lajoonpark.com/api/compose`).
- Opening caption: `welcome to your suitcase.`
- Rain asks, in order: `make it rain`, `more rain`, `even more rain`, `MORE RAIN PLEASE`, `RAIN!!!!!`. No caption on the build-up or the storm.
- Out: 1920×1080, 60 fps, H.264 + AAC; length 75–90 s.

## Review Focus

- Parallel parts see a different storm (lightning at random times) → seams in the picture. Pin: `Math.random` seeded in `clock.js`; check frames either side of each part boundary.
- Two quick directions ask for the same bars → one take overwrites another. Pin: the take name carries the direction.
- A recording run's timing differs from the replay → the replay asks for bars no take covers. Pin: the clock waits while recording; a `--dry` replay afterwards must ask for no missing take.
- The hiss or thunder heard off its picture. Pin: the effect log carries the page time plus the delay; check the hiss frame against the sound peak.
- The click misses the cat (the spot sits under the notes canvas). Pin: `--dry` prints the cat's pose history; it must include `hiss`.

---

### Task 1: Takes by direction, and recording

**Files:** Modify `video/film.mjs`, `video/README.md`; rename `video/takes/cat/next 8-9 fresh.txt` → `next 8-9 fresh make-it-rain.txt`.

- [ ] Take name: `${mode} ${from}-${to}` plus, when `fresh`, ` fresh ${slug(direction)}` where `slug` lowercases and keeps `[a-z0-9]` runs joined by `-`.
- [ ] `--record`: when a take is missing, POST the request body to the live site, save the whole answer text as the take, and hold the frame loop until it is saved.
- [ ] Verify: `node film.mjs --dry` with the old plan asks only for takes that exist.

### Task 2: The studio's sounds in the log and in the mix

**Files:** Modify `video/clock.js`, `video/camera.js`, `video/sound-page.ts`, `video/sound.mjs`, `video/film.mjs`.

- [ ] `clock.js`: replace `Math.random` with a seeded generator.
- [ ] `camera.js`: wrap `engine.effect(effect, delaySec)` → `film.effects.push({ t: now/1000 + delaySec, effect })`; wrap `engine.setStorm(on)` → `film.storms.push({ t, on })`. `film.mjs` writes both into `out/log.json` (shifted like the notes).
- [ ] `sound-page.ts`: play each effect with `playEffect(ctx, effect, t)` in `withCues`; during a storm the rain texture is `max(mix.rain, 1)` with a 2 s ramp, as in `engine.setMix`.
- [ ] `sound.mjs`: the thump cue takes the first cast after the new band, not the last.

### Task 3: The new timeline

**Files:** Modify `video/plan.mjs`, `video/camera.js` (selectors starting with `[` are measured like `.knob-row`).

- [ ] Caption `welcome to your suitcase.` in place of the old opening one.
- [ ] Cat beat after the note ride: camera on `[data-spot="cat"]`, pointer to it, a press, about 1.7 s of hiss held.
- [ ] Rain: the old beat at the first ask, then four quick text-box/window cuts, the fifth ask brings the storm; hold on the wide room, then take it home and the card. `LENGTH` about 83.
- [ ] Record the missing takes with `--record`, then `--dry` again: no missing take, the cat hissed, the storm came.

### Task 4: Film, sound, cut, and check

- [ ] `--every 30` look, contact sheet, fix timing.
- [ ] Full render in three parts, `sound.mjs`, `levels.mjs`, `cut.sh`.
- [ ] Check: length, loudness, the hiss and the first thunder against their frames, the part seams.
- [ ] Commit on `feat/launch-video-eggs`.
