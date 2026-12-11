# Launch video: design

**Why.** The Burn the Chat entry needs a demo video of about a minute, and most people first meet Suitcase through it, often on mute in a feed. It should feel indie, fun and inviting, never cold or techy. Story approved by the owner on 2026-12-12. **[call]** marks choices made by the builder.

## The story

One small story, not a tour of features. No voice: music, plus a few captions handwritten on masking tape.

| Time | Picture |
|---|---|
| 0–14s | Close-ups, left to right, each player joining as the camera finds it: bass strings, guitar, piano keys under the sleeping cat, drums. No interface, no words. Ends on the little suitcase drawn on the kick drum. |
| 14–20s | Zoom out to the whole studio and the desk. Notes start flying. The song ends; the room goes quiet. |
| 20–30s | To the text box. Someone types a feeling and a new band drops into place. |
| 30–42s | Knobs land, named after what was typed. One is turned and the music follows. Then we ride a falling note down to its key. |
| 42–52s | "make it rain": rain on the window, lamps still warm, a rain knob on the desk. |
| 52–60s | Take it home, zoom out, then the name, the link and "built with OpenUI". |

**It fails if** it looks like a feature list, the captions explain instead of invite, it stutters, sound and picture drift, or it makes no sense on mute.

**Not in it:** a voice-over, Suno's website, stock music, a 3D remake of the room.

## Approaches

1. **Film the real app, frame by frame (picked [call]).** A script opens the app, moves a camera over it and steps time itself, one video frame at a time. Always smooth, exactly in sync, and repeatable after a change.
2. Screen-record it live. Simple, but this machine has no graphics card, so it would stutter, and every retake differs.
3. Rebuild the scenes in a video tool. Full control, but it is a drawing of the app and not the app.

## How it is made

- **Nothing in `src/` changes for the video.** Everything lives in `video/`.
- **Songs are the AI's own.** The live site writes them; each answer is saved in `video/takes/` and replayed. Two liberties [call]: waiting for the AI is shortened, and in the opening each player's first bars are muted until the camera reaches them.
- **Sound** comes from the app's own instruments: the notes the app plays are logged with their times, rendered offline per player, and mixed.
- **Camera:** a soft blur behind the close-ups, a slight handheld sway, moves that land on the beat [call].
- **Out:** 1920×1080, 60 fps, H.264 and AAC, loud enough for a phone.

## Checks

Contact sheet looked at shot by shot, notes against keys compared in stills, sound peaks and loudness measured, length between 55 and 70 seconds.
