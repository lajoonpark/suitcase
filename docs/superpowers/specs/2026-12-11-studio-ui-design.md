# Design: the studio (Suitcase UI redesign)

Date: 2026-12-11 · Status: waiting for the owner's approval

Builds on `2026-12-11-burn-the-chat-melody-design.md`. That document still governs the music, the AI, the knobs, the free tier and the MIDI export. This one replaces its "Look" and changes the screen layout.

Anything marked **[call]** was chosen by Claude, not asked for by the owner.

## 1. Intent

The owner, on the working version: "really cool… really fast, and seamless", but the UI "looks generic, and boring". They want the app to have "its own language to speak": **warm and inviting, indie, not minimalist and cold**. The picture they gave: you're in a studio. The controls are a huge mixing desk, and a glass wall looks into the room where the instruments sit.

So you are the producer. You tell the band how it should feel, they play it on the other side of the glass, and you work the desk.

**Who it's for:** people opening the public link, and the Burn the Chat judges, who mostly see a ~1-minute video. Deadline: Dec 20, 2026, 11:59 PM PT.

## 2. Goals

1. At first glance it is a recording studio, and nobody would call it a template.
2. The band visibly plays. Every note you hear moves the instrument that makes it.
3. The desk is real. Everything on it shows or does something true about the song.
4. The room follows the feeling. Turning a knob changes the light in there, not just the sound.
5. Everything that works today keeps working: speed, timing, knobs, rewrites, keep going, your key, export.

## 3. Non-goals

- Musicians or characters. The instruments play themselves. **[call]**
- Changing the music, the AI's output format or which components the AI can use
- Per-instrument mute, solo or volume (a good later idea)
- Notes falling onto the individual instruments (option B, not chosen)
- A phone-first layout. Desktop is the demo target; phones must work.

## 4. Anti-goals: failure even if it technically works

- **Notes drift from the sound, or the picture stutters.** Timing beats decoration every time.
- **The room makes the notes hard to read.** The falling notes stay the brightest thing on screen.
- **Set dressing that lies.** No dead dials, or controls that look usable and aren't.
- **It looks AI-made or stock.** No generated pictures, no glossy fake-real textures.
- **Lost in the theme.** A first-time visitor still knows within seconds where to type and what to press.
- **It reads as a chat app.** There is still one prompt and no message history.

## 5. Approaches

**Where the notes fall:** (A) down the glass onto a full-width keyboard, or (B) onto each instrument. **The owner chose A**: the notes stay big and the melody stays easy to follow.

**How the room is made:**

| | Good | Trade-off |
|---|---|---|
| **1. Illustrated in code (chosen)** | Every part can move, the lights can follow the song, sharp and light to load, own voice | Stylised, not realistic |
| 2. Painted AI backdrop | Rich at first glance | Hard to animate, heavy, risks looking AI-made |
| 3. 3D room **(in reserve)** | Real depth and light | Most work, most likely to stutter |

**The owner chose 1, and keeps 3 in reserve in case 1 "just doesn't feel right".** Section 11 has the early checkpoint where that gets decided, before most of the work is done.

## 6. The screen

```
┌───────────────────────── window frame ─────────────────────────┐
│ Suitcase                  (lamp)                 ● recording    │
│        ▐          ▌            ▐   ▌                ▪    ▪  ▪   │
│   ▌    ▐          ▌      ▌     ▐        ▌           ▪       ▪   │
│  bass        guitar on          upright             drum kit    │
│  + amp        a stand            piano              on a rug    │
├──────────── full-width keyboard ───────────────┬ kick snare hat ┤
│ [ Tell the band how it should feel…        ] (Play it)          │
│ ┌ Empty Rooms ┐   ◉          ▭       ┃ ┃ ┃ ┃ ┃ ┃   ◔ ◔ ◔ ◔     │
│ │ A minor, 70 │ loneliness  resolve  faders       meters        │
│ └─ tape ──────┘  [Keep going] [Play again]   [Export for Suno]  │
└───────────────────────────── desk ─────────────────────────────┘
```

At 1280×760 the glass takes a bit more than half the height, then the keyboard, then the desk. The whole desktop screen fits without scrolling.

### 6.1 The glass and the room

- **Order, left to right: bass, guitar, piano, drums.** This follows where the notes already land, so each instrument's notes fall in front of it. **[call]**
- **Colours tie notes to instruments.** Each instrument is painted in its notes' colour: plum bass, teal guitar, honey piano, coral drums. **[call]**
- **What moves:** bass and guitar strings shake, piano keys dip, the kick thumps, the snare jumps and the hi-hat tips. How far depends on how hard the note is played. At rest, the room is still apart from a slow lamp glow.
- **What's in there:** wood panelling, a patterned rug, lamps, cables, a plant, and a small back window. Set dressing sits low in contrast, behind the notes.
- **The glass** has a faint reflection and a slight tint, which also separates the notes from the room.

### 6.2 The room follows the feeling

This uses the same six settings the knobs already change, so it works for any knob the AI invents. **[call]**

| Setting | In the room |
|---|---|
| brightness | lamps warm up or dim |
| space | the back of the room falls into haze |
| loudness | instruments move more or less |
| tempo | tape reels on the desk turn faster or slower |
| the song's scale | back window: dusk for minor, late sun for major |

Changes ease over about half a second. The room never gets so dark that the instruments vanish.

### 6.3 The desk

- **The prompt** is how you talk to the band: "Tell the band how it should feel". The button says **Play it**, then **New song** once there is one. **[call]**
- **Song title** sits on a strip of tape in the record-sleeve face, with key, tempo and bars handwritten below. Tempo and bars are live: they change with the tempo setting and after "Keep going". **[call]**
- **Feeling knobs** are the biggest things on the desk: chunky, worn and labelled on tape. They stay OpenUI components drawn from the AI's streamed answer, and appear on the desk as the AI writes them.
- **Six faders** (tempo, loudness, brightness, space, swing, density) slide by themselves when you turn a feeling knob, so you see what "loneliness" does. **You can also drag them.** **[call]**
  - Dragging changes the sound at once. It never calls the AI, so it costs nothing.
  - The export follows tempo, loudness, density and swing. Brightness and space can't be stored in a MIDI file. **Swing is new in the export:** today's files leave it out, so they don't match what you hear. **[call]**
  - Your adjustment is added on top of the knobs, stays when you turn a knob, and resets with a new song. Double-click, or Delete on the keyboard, resets one fader.
  - Swing rests at the bottom and density at the top, because those settings only go one way.
  - **A fader with nothing to act on is parked:** dimmed, not draggable, with a short reason. Density only thins quick off-beat hi-hats, so it parks in a song without them. Swing parks in a song with no off-beat notes. What density and swing do to the sound doesn't change. **[call]**
- **Four level meters**, one per instrument, with needles that follow the notes being played.
- **Tape reels** turn while the song plays and stop when it stops.
- **Keep going**, **Play again** and **Export for Suno** keep their names and behaviour, apart from swing in the export. **Your key** moves to a corner of the desk.
- **No brand names** or copied equipment designs anywhere.

### 6.4 States

| State | What you see |
|---|---|
| First visit | The room is lit and quiet. The three example prompts are paper notes taped to the glass; clicking one plays it. The desk is there with its faders at rest, and bare tape where the knobs will go. |
| The AI is writing | Status text as now. The recording light comes on when the music starts. |
| Playing | Recording light on, reels turning, instruments moving |
| Song over | Everything settles, the light goes off, "Play again" appears |
| Problem | The message shows in plain words near the prompt. If a song is playing, the room carries on. |
| Key dialog | Same wording and behaviour, restyled as a sheet of studio paper |

## 7. Look

- **Style:** hand-drawn gig poster. Flat warm colours, slightly uneven dark-brown outlines, light print grain. No glossy gradients or photo textures.
- **Starting colours** (tuned at the checkpoint): walnut `#3B241A`, oxblood wall `#5A2A27`, moss `#4F5B3A`, mustard `#E0A23A`, paper `#F0DFC0`, ink `#1F1410`. Note colours start from today's and shift warmer. **[call]**
- **Type [call]:** *Caprasimo*, a soft, chunky 1970s record-sleeve face, for the name and song title. *Patrick Hand* for the tape labels. *Karla* for everything you need to read quickly. These replace Instrument Serif and Geist.
- **The name:** "Suitcase" and "a band in your suitcase" always appear together. An open instrument case covered in stickers sits in the room, so the name still makes sense in a studio. **[call]**

## 8. Constraints

- **Timing:** the room, meters and reels read the same song timeline and clock as the falling notes. They never keep their own time. The audio scheduling isn't touched.
- **Speed:** 60 frames a second on an ordinary laptop while a song plays. The background is drawn once, and only moving parts update. If something has to give, set dressing goes first.
- **OpenUI stays in the loop.** The AI answers in OpenUI Lang and the title and knobs render while it streams.
- **Accessibility:**
  - Knobs, switches and faders work by keyboard and are announced to screen readers.
  - Text meets 4.5:1 contrast, including handwriting on tape. Handwriting is never smaller than 14px.
  - With "reduce motion" on, instruments glow instead of moving, and the notes still fall.
  - No flashing lights; the lamps never pulse to the beat.
- **Sizes:** 1280×760 and up; 844×390 (phone sideways); 390×844 (phone upright). No sideways page scrolling.
  - On phones, the glass and keyboard stay pinned at the top, so you always see the band react. The desk scrolls beneath them: prompt and feeling knobs first, then buttons, faders and meters. **[call]**
- **Assets:** all drawings are original and made in code. Fonts come from Google Fonts, served by the app itself. No new runtime libraries are expected.

## 9. How it fits the code

For the plan to detail:

- The falling-notes canvas (`src/view/Stage.tsx`) keeps its drawing and geometry, with a see-through background and warmer colours. The room goes behind it as its own component.
- New pure, tested functions work out from the timeline how much each instrument is moving and each meter's level, and turn the current mix into room light.
- `applyLevers` (`src/levers/levers.ts`) also accepts the fader adjustments. With none, the result is exactly what it is today.
- The knob and switch components in `src/lang/` are restyled. Their names and props don't change, so the AI's instructions don't either.

## 10. Testing

- **Automatic:** fader maths, parked faders, swing in the export, instrument movement, meter levels, room light, and keyboard use of the faders. All existing tests keep passing.
- **In a browser:** screenshots of each state at all three sizes, plus a frame-rate check while a song plays.
- **By the owner:** how it feels, and that the notes still land with the sound.

## 11. Order of work

1. **Look check (go / no-go).** The room, glass and desk drawn at real size with notes falling from a fixed example song, instruments moving, and a lamp that follows one knob. Enough to judge the feel, nothing more. The owner then decides: carry on, adjust, or switch to the 3D room. **Ready by Dec 13, decided by Dec 14**, because a later switch to 3D is unlikely to be finished in time. The 3D room isn't planned in detail unless it's chosen, and it would need a 3D library. Work that's the same either way (fader maths, meter levels) can go ahead meanwhile. **[call]**
2. **Room and glass** finished, with the room following the feeling.
3. **The desk:** knobs, faders, meters, reels, buttons.
4. **States, phones and accessibility.**
5. **Polish**, by about Dec 17, leaving time for the demo video and submission.

**If time runs short, cut in this order:** the back window, haze, stickers and small props, tape reels, dragging the faders (they would then be drawn as plain indicators, with no handles to grab).

## 12. Left to the builder

The exact drawings, spacing, easing and sizes, how the art is split into files, and small wording, all within sections 6 to 8.

## 13. Risks

- **The drawings may not be good enough.** Illustration in code is the hard part. That's why the look check comes first.
- **The glass gets shorter** than today's note area, so notes have less room to fall. Check at the look check that the music is still easy to read ahead; if not, shrink the desk.
- **A busy scene behind bright notes.** Judge it with a dense song, not just a sparse one.

## Added after the look check

- **Notes fly in.** Each note leaps from the instrument that plays it and lands in its place on the glass, up to 0.9 s in the air and always down before it sounds. A note is thrown only once the AI has written it. With reduced motion it fades in where it belongs.
- **One silent bar first.** Every song starts a bar early, so the first notes fly in too. "Keep going" after the end replays the last bar as its run-up.
- **No accidental drum solos.** Parts play wherever the model writes them. If only drums come back, the app asks once more before playing them.
