# Design: the band dresses up, tapes, and a desk that grows

Date: 2026-12-11 · Status: waiting for the owner's approval

Builds on `2026-12-11-burn-the-chat-melody-design.md`, `2026-12-11-live-writing-design.md` and `2026-12-11-studio-ui-design.md`. Where they disagree, this one wins.

Anything marked **[call]** was chosen by Claude, not asked for by the owner.

## 1. Intent

The owner wants Suitcase to be "the obvious choice for the judges to pick". Judges score the Application track 1 to 5 on **usefulness, interface fit and polish**, and the track asks for "something useful that people come back to" ([rules](https://www.burnthechat.com/)). A separate prize goes to the build with the most upvotes.

| Feature | What it adds | Scores on |
|---|---|---|
| **A. The band dresses for the song** | The AI picks the instruments for your prompt. You can swap them. | Interface fit |
| **B. Tapes** | Songs are kept, shared by link, and saved as audio. | Usefulness, coming back, votes |
| **C. The desk grows** | Tell the band something mid-song and the AI builds a new control for it. | Interface fit |

The owner asked for A, and chose B and C from a list of four. "Hum it" was the fourth and is not in this round.

Each feature has its own plan and works without the ones after it. Build in the order A, B, C.

**Reversed from earlier documents:** "Not doing: saving songs, letting the AI add knobs mid-song", and "The knob set is fixed per song".

## 2. Goals

1. Two different prompts give two bands that look and sound different.
2. Changing an instrument is heard within about a third of a second and never calls the AI.
3. A refresh, or coming back tomorrow, never loses a song.
4. Someone who opens a shared link hears the song and sees the band without an account, a key or any AI call.
5. Saying "make it rain" puts a working "rain" control on the desk while the band keeps playing.

## 3. Non-goals

- Accounts, a public gallery, comments or likes
- Editing notes by hand
- More than four players, or two sounds for one player at a time
- New kinds of control beyond the existing knob and switch
- Recording knob turns over time. Audio and MIDI use the desk as you left it, as MIDI already does.
- Humming, microphones and vocals

## 4. Anti-goals: failure even if it technically works

- **The music stops or stutters** because a sound is downloading, a tape is saving or a file is being made.
- **A label that lies.** If the tape says "violin", you hear and see a violin. A "rain" knob makes it rain.
- **The AI undoes your choice.** It may only change a sound you picked when you ask it to in words.
- **It looks like a settings page.** You change the band by touching the band.
- **One good drawing and seven weak ones.** Fewer instruments beats weak ones.

## 5. Approaches

**A. How the AI says who plays**

| | Good | Trade-off |
|---|---|---|
| **A `Player("violin")` component in the controls array (chosen)** | A real OpenUI component. A missing or wrong one leaves the usual instrument in place. The same array can change players mid-song (feature C). | The controls array holds two kinds of thing |
| New arguments on `Song` | Short | Every later argument moves along, so one slip breaks the whole answer |
| Pick sounds from keywords in the prompt, without the AI | Free and instant | Not the AI's choice, and poor on anything unusual |

**B. What a tape is**

| | Good | Trade-off |
|---|---|---|
| **The song as one OpenUI Lang program, rebuilt from the timeline (chosen)** | Saves exactly what played. The app reads it with the parser it already has. | Chords have to be recognised again from their notes |
| Keep the model's raw answers | Nothing to rebuild | Bars get rewritten and cut off, so the raw answers aren't what played |
| Keep the list of notes as JSON | Simple | Bigger, and the AI couldn't carry the song on without its chords |

**B. How a link carries the song:** stored under a short id in the Redis database the free tier already uses **(chosen)**. Putting the whole song in the link needs no storage, but the links get thousands of characters long and can't have a picture or a title when posted.

**C. How a new control arrives:** in the answer that already brings the next bars **(chosen)**. It costs no extra request and lands a moment before the music it belongs to. A separate "make me a control" request would be a little more reliable, but costs more and could arrive out of step.

## 6. Feature A: the band dresses for the song

### 6.1 The sounds **[call]**

Four players, three sounds each. Eight are new.

| Player | Default | New | New |
|---|---|---|---|
| Melody | upright piano | music box (synth) | violin |
| Chords | acoustic guitar | electric guitar | harp |
| Bass | electric bass | upright bass | synth bass (synth) |
| Drums | drum kit | brushes (synth) | drum machine (synth) |

- Violin, electric guitar, harp and upright bass are recordings from the same CC BY 3.0 library as today's. They are cut to a few seconds each so that all four together stay under 2 MB.
- Each player keeps their place and note colour whatever they play, so the falling notes still match.

### 6.2 What the AI does

- It opens each song by picking one sound per player, before the knobs.
- It is told what each player is holding, and to write for it.
- What it doesn't pick, or gets wrong, stays at the default.

### 6.3 What you do

- **Each player has a small tape label at their feet** with the name of their instrument. Clicking it opens a paper note with:
  - the three sounds for that player
  - **Busier** and **Simpler**, which ask the AI to change how that player writes
  - **Sit this one out**, which silences the player at once without the AI, and brings them back at once
- Both the drawing and the sound change. Notes already ringing finish on the old sound.
- If the new sound isn't downloaded yet, the old one plays on until it is.
- A player sitting out has no notes on the glass, a dimmed drawing and a resting meter, and isn't in the export. The AI keeps writing their part so they can come back mid-bar.
- A new song starts with a new band. Nothing carries over.
- The band's names are written under the song title on the desk, drawn by OpenUI.

### 6.4 Export

MIDI tracks carry the name and General MIDI number of the sound that played.

## 7. Feature B: tapes

### 7.1 The shelf

- **Every song is put on the shelf by itself**, from its opening on, and updated as it grows. No save button.
- The shelf opens from a **Tapes** button in the top beam. Each tape shows its title, key, tempo, length and date, with **Play** and **Erase**.
- It holds the last 30 songs, in this browser only, and says so. The oldest goes first when it's full. **[call]**
- If there is a tape, the first screen offers the latest in place of the third example.
- Playing a tape brings back everything: band, knobs, faders, who sits out. It costs nothing.
- **Keep going** carries it on, with the AI writing from where it stopped. Your own tape is updated. Someone else's becomes a new tape on your shelf.

### 7.2 Take it home

One button on the desk, **Take it home**, replaces "Export for Suno" and opens a sheet with three choices **[call]**:

| Choice | What you get |
|---|---|
| **Copy a link** | Anyone with it can play the song and carry it on |
| **Audio file** | A WAV, with the desk as it is now, up to 10 minutes |
| **MIDI for Suno** | The same file as today |

### 7.3 Links

- A link is a snapshot. Carry the song on and share again, and you get a new link.
- Opening one shows the title, the words it was made from and **Play the tape**. Nothing sounds before that, because browsers don't allow it.
- The share sheet says that your words go along with the song.
- The link shows a picture of a cassette with the song's title when it's posted.
- Links last a year. Each visitor can make 30 a day. They aren't listed anywhere. **[call]**
- A link that doesn't exist gets its own page with a way to the studio.
- Without the database: links work in development (kept in memory) and are refused politely in production. Everything else works.

## 8. Feature C: the desk grows

- When you tell the band something mid-song, the AI may answer with **up to two new controls** and may change players, in the same answer as the next bars.
- **The control does what it says.** Two new things a control can pull, besides today's six: **rain** and **crackle** (old vinyl). Both are made in the browser and only sound when a control asks for them. Rain also runs down the back window. **[call]**
- It lands on the desk on mustard tape, so you see which ones are new.
- If the words don't call for a control ("faster"), none appears.
- **At most five controls.** The opening now brings two or three, where it was two to four. When the desk is full, a new control takes the place of the oldest one that was added. The opening's own controls never go. **[call]**
- A control with the same name as one on the desk replaces its setting; there are never two.
- The AI can only change the desk or the band in the answer to something you just said, never by itself later.
- Asking for an instrument in words works too ("swap the piano for a violin").

## 9. Constraints

- Everything in the earlier documents still holds: the one clock, 60 fps, 4.5:1 contrast, keyboard and screen-reader use, reduced motion, no brand names, no flashing, and the three screen sizes (1280×760, 844×390, 390×844).
- Copy is plain and short, and the app never shows a raw error.
- No new runtime libraries.
- The server never stores or logs a visitor's key. A tape never contains one.
- What arrives in a shared tape is untrusted: checked for size and shape on the server, parsed by the same tolerant parser as the AI's answers, and only ever shown as text.
- Submissions close **Dec 20, 2026, 11:59 PM PT**. Building stops on **Dec 17** **[call]**.

## 10. Order and what to cut

| Dates | Work |
|---|---|
| Dec 11 to 13 | A. The owner listens and looks before it's finished (plan A, task 5). |
| Dec 14 to 15 | B |
| Dec 16 | C |
| Dec 17 | Slack, then stop building |
| Dec 18 to 20 | Polish, video, submit |

**If time runs short, cut in this order:** crackle, the link picture, the two weakest new instruments, the audio file. Tapes and one working "rain" control are the last to go.

## 11. Risks

- **Eight drawings in code in two days.** The biggest risk. The look check comes early, and any instrument that isn't good enough is left out of the list the AI picks from.
- **The AI may pick the same band every time.** Checked with the benchmark script. If so, the instruction is changed before anything else is built on it.
- **Synthesised sounds can be cheap-sounding.** The owner listens at the same check.
- **More instructions may slow the opening.** Measured before and after. The band must still start in about the same time.

## 12. Left to the builder

The drawings, exact sound settings, spacing, easing and small wording, within sections 6 to 9.
