# Launch video: design

**Why.** The Burn the Chat entry needs a demo video, and most people first meet Suitcase through it, often on mute in a feed. It should feel indie, fun and inviting, never cold or techy. Story approved by the owner on 2026-12-12. **[call]** marks choices made by the builder.

**Second cut (2026-12-12).** The first cut was never posted; this one replaces it. The owner wanted it more fun, with two of the studio's easter eggs: the cat hissing when poked, and asking for rain five times until it rains inside. The entry may run up to two minutes; the film aims for about 80 seconds, so the new beats get room without the whole thing dragging in a feed [call]. The opening caption is now "welcome to your suitcase." (lowercase, like the other tape).

## The story

One small story, not a tour of features. No voice: music, plus a few captions handwritten on masking tape.

| Time | Picture |
|---|---|
| 0–14s | Close-ups, left to right, each player joining as the camera finds it: bass strings, guitar, piano keys under the sleeping cat, drums. No interface, no words. Ends on the little suitcase drawn on the kick drum. |
| 14–20s | Zoom out to the whole studio and the desk: "welcome to your suitcase." Notes start flying. The song ends; the room goes quiet. |
| 20–30s | To the text box. Someone types "my cat is judging me but in a loving way" and a new band drops into place. |
| 30–39s | Knobs land, named after what was typed. One is turned and the music follows. Then we ride a falling note down to its key. |
| 39–44s | The cat proves the prompt right: the pointer pokes it, asleep under the music box table, and it wakes and hisses. No caption. |
| 44–51s | "make it rain": rain on the window, lamps still warm, a rain knob on the desk. |
| 51–68s | The asks get bolder, in quick cuts between the text box and the window: "more rain", "even more rain", "MORE RAIN PLEASE", "RAIN!!!!!". On the fifth it rains inside the studio: lightning, thunder, puddles. Hold on it. No caption: the joke has to read on mute. |
| 68–83s | Take it home, zoom out, then the name, the link and "built with OpenUI". |

**It fails if** it looks like a feature list, the captions explain instead of invite, it stutters, sound and picture drift, or it makes no sense on mute.

**Not in it:** a voice-over, Suno's website, stock music, a 3D remake of the room.

## Approaches

1. **Film the real app, frame by frame (picked [call]).** A script opens the app, moves a camera over it and steps time itself, one video frame at a time. Always smooth, exactly in sync, and repeatable after a change. The second cut keeps it: the easter eggs are in the real app, so they are filmed, not drawn.
2. Screen-record it live. Simple, but this machine has no graphics card, so it would stutter, and every retake differs.
3. Rebuild the scenes in a video tool. Full control, but it is a drawing of the app and not the app.

## How it is made

- **Nothing in `src/` changes for the video.** Everything lives in `video/`.
- **Songs are the AI's own.** The live site writes them; each answer is saved in `video/takes/` and replayed. Two liberties [call]: waiting for the AI is shortened, and in the opening each player's first bars are muted until the camera reaches them. Each rain ask is a real direction to the AI, so a take's name carries the direction it answers [call]. New takes are recorded by the film itself (`--record`), with the film's clock stopped while the live site answers, so a replay asks for exactly the same things.
- **Sound** comes from the app's own instruments: the notes the app plays are logged with their times, rendered offline per player, and mixed. The studio's own sounds (the hiss, the thunder) and the storm's downpour skip the note log in the app, so the film logs them too and the sound script plays them with the app's own effects code [call].
- **Chance:** the lightning comes at random moments. The film fixes the page's random numbers, so every part of a parallel render, and every retake, sees the same storm [call].
- **Camera:** a soft blur behind the close-ups, a slight handheld sway, moves that land on the beat [call].
- **Out:** 1920×1080, 60 fps, H.264 and AAC, loud enough for a phone.

## Checks

Contact sheet looked at shot by shot, notes against keys compared in stills, the hiss and each thunder heard where the picture shows them, sound peaks and loudness measured, length between 75 and 90 seconds.
