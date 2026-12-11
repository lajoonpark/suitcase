# The launch video

Films the real app, one frame at a time. The design is in `docs/superpowers/specs/2026-12-12-launch-video-design.md`.

```bash
npm run build && npx next start -p 3311   # in the repo root
cd video && npm install
node film.mjs --every 30                  # a quick look: out/look
for i in 1 2 3; do node film.mjs --part $i/3 & done; wait   # every frame: out/frames
node sound.mjs                            # out/sound.wav, from what the app played
./cut.sh                                  # out/suitcase-launch.mp4
```

- `plan.mjs`: shots, captions, typing and timing. Change the film here.
- `clock.js`: gives the app the film's clock, so nothing stutters and every take is the same.
- `camera.js`: camera, captions, pointer, and the log of every note played.
- `sound-page.ts`: plays that log on the app's own instruments (`src/audio`), plus small sounds such as keys and tape.
- `takes/`: the AI's answers, recorded from the live site. If the timing changes, the app may ask for other bars, and `film.mjs` stops at the missing file.
  `record-opening.mjs` writes a new opening tune.

What isn't as it happened: waiting for the AI is shortened, the opening tune's bars are put in an order that lets the players come in one by one, and the count-in is added.
Copying the link at the end makes no real link.
