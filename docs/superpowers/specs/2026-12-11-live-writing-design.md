# Writing the song while it plays

**Why.** Suitcase streamed a whole 8-bar song in 1.3 to 3.5 s and then played it. The buildathon is about something happening live, so the band now writes a couple of bars at a time, while it plays the ones before them. Agreed with the owner on 2026-12-11: a song keeps going until **End song** is pressed.

**Approaches considered**
- *Short sections, written just in time (chosen).* The next bars really do not exist yet, so knobs and words can shape them. Costs more requests and needs a fallback when the model is slow.
- *Slow down the display of one long answer.* Cheap, but it is theatre, and the code is open.
- *One endless stream.* Cannot hear about a knob turned halfway through.

**How it works**
- The first request writes the title, the knobs and bars 1-2. Playback starts as soon as bar 1 is written, after one silent bar.
- From then on the session asks for the next section when the music left to play is down to the model's usual writing time plus a safety margin. A section is 2 bars, or 4 when the tempo makes 2 too short to write in time. One request at a time.
- Each request carries the prompt, the latest direction, the knob positions at that moment, what the song has done so far, and the plan for these bars.
- The plan goes round: idea, contrast, idea back, somewhere new, 8 bars each, with its own instruction for every 4 bars (`src/lang/form.ts`).
- The model copies whatever it is shown in full, so it sees only the last 2 bars that way. Older bars are summed up as chords and tune, next to the chords of the key that have had a rest. The opening is shown again when it is due back (`src/lang/memory.ts`).
- Letting go of a knob, or typing a direction while a song plays, replaces the bars that are written but not close to playing yet.
- A section that is late: the band holds its last chord and loops the drums (existing filler). One that fails is asked for again, three times at most, then the song plays out.
- **End song** asks for a two-bar ending and stops after it. Pressing again stops at once. After that: Play again (the same take) or Keep going (writes on).
- A ticker shows the model's own OpenUI Lang as it arrives, with the bars it is for.
- No time limit on a song. On the free tier, bars are limited per visitor per day, on top of the daily spend cap, because an open tab spends the owner's money.

**Not doing:** accounts, saving songs, letting the AI add knobs mid-song.
