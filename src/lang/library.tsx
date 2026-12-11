import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { useContext } from "react";
import { z } from "zod/v4";
import { useDeskMix } from "@/levers/trimStore";
import { liveHeader, SongHeaderContext } from "@/song/liveHeader";
import { KnobControl, ToggleControl } from "./controls";

// Zod key order is the positional argument order in OpenUI Lang.

const knobProps = z.object({
  label: z.string().describe('Name of the feeling this knob controls, e.g. "loneliness"'),
  levers: z
    .string()
    .describe(
      'Comma-separated lever:direction pairs, e.g. "tempo:-,loudness:-,space:+". Levers: tempo, loudness, brightness, space, swing, density. Direction + or -',
    ),
  value: z.number().optional().describe("Starting position 0..100 (default 50)"),
});

const toggleProps = z.object({
  label: z.string().describe('Name of the switch, e.g. "let it resolve hopefully"'),
  levers: z.string().describe("Same format as Knob levers; applied fully when on"),
  value: z.boolean().optional().describe("Starting state (default false)"),
});

const drumPatternProps = z.object({
  fromBar: z.number().describe("First bar (1-based)"),
  repeat: z.number().describe("How many bars this one-bar pattern repeats"),
  kick: z.string().describe('16 steps, one per 16th note: "x" hit, "X" accent, "." rest'),
  snare: z.string().describe("16 steps, same format as kick"),
  hat: z.string().describe("16 steps, same format as kick"),
});

const chordProps = z.object({
  symbol: z.string().describe('Guitar chord symbol, e.g. "Am7", "Fmaj7", "Gsus4"'),
  bar: z.number().describe("Bar (1-based)"),
  beat: z.number().describe("Beat within the bar, 1 to 4.75 (fractions allowed)"),
  length: z.number().describe("Length in beats"),
  strum: z.boolean().optional().describe("Strum the strings one after another"),
});

const noteProps = z.object({
  instrument: z.enum(["piano", "bass"]).describe("piano = melody, bass = bass line"),
  pitch: z.string().describe('Scientific pitch name, e.g. "A4", "C#5", "Eb2"'),
  bar: z.number().describe("Bar (1-based)"),
  beat: z.number().describe("Beat within the bar, 1 to 4.75 (fractions allowed)"),
  length: z.number().describe("Length in beats"),
  velocity: z.number().optional().describe("Loudness 0..1 (default 0.7)"),
});

export type KnobProps = z.infer<typeof knobProps>;
export type ToggleProps = z.infer<typeof toggleProps>;
export type DrumPatternProps = z.infer<typeof drumPatternProps>;
export type ChordProps = z.infer<typeof chordProps>;
export type NoteProps = z.infer<typeof noteProps>;

export const Knob = defineComponent({
  name: "Knob",
  description: "A dial for one feeling in the song. The listener turns it to reshape the music.",
  props: knobProps,
  component: ({ props }) => <KnobControl label={props.label} initial={props.value} />,
});

export const Toggle = defineComponent({
  name: "Toggle",
  description: "An on/off switch for one feeling in the song.",
  props: toggleProps,
  component: ({ props }) => <ToggleControl label={props.label} initial={props.value} />,
});

export const DrumPattern = defineComponent({
  name: "DrumPattern",
  description: "One bar of drums, repeated for several bars. Plays, draws nothing.",
  props: drumPatternProps,
  component: () => null,
});

export const Chord = defineComponent({
  name: "Chord",
  description: "A guitar chord. Plays, draws nothing.",
  props: chordProps,
  component: () => null,
});

export const Note = defineComponent({
  name: "Note",
  description: "A single melody (piano) or bass note. Plays, draws nothing.",
  props: noteProps,
  component: () => null,
});

/** Key, tempo and length. Once the band plays, tempo and length are the live ones. */
function SongMeta({ musicKey, scale, bpm }: { musicKey: string; scale: string; bpm: number }) {
  const mix = useDeskMix();
  const header = useContext(SongHeaderContext);
  const live = header && liveHeader(header, mix);
  return <p className="song-meta">{`${musicKey} ${scale}, ${live ? `${live.bpm} BPM, ${live.bars} bars` : `${bpm} BPM`}`}</p>;
}

export const Song = defineComponent({
  name: "Song",
  description: "The whole song: header, the listener's controls, then every musical part.",
  props: z.object({
    title: z.string().describe("Short evocative title"),
    bpm: z.number().describe("Tempo in beats per minute"),
    key: z.string().describe('Tonic, e.g. "A", "F#"'),
    scale: z.string().describe('"major", "minor", "dorian", ...'),
    bars: z.number().describe("How many bars this answer holds"),
    knobs: z.array(z.union([Knob.ref, Toggle.ref])).describe("2 to 4 controls made for this prompt"),
    parts: z
      .array(z.union([DrumPattern.ref, Chord.ref, Note.ref]))
      .describe("All musical parts, one per line, in writing order"),
  }),
  component: ({ props, renderNode }) => (
    <section className="song-panel" aria-label="Song controls">
      <header className="song-header">
        <h2 className="song-title">{props.title}</h2>
        <SongMeta musicKey={props.key} scale={props.scale} bpm={props.bpm} />
      </header>
      <div className="knob-row">{renderNode(props.knobs)}</div>
    </section>
  ),
});

export const library = createLibrary({
  root: "Song",
  components: [Song, Knob, Toggle, DrumPattern, Chord, Note],
  componentGroups: [
    {
      name: "Song",
      components: ["Song"],
      notes: [
        "Write root = Song(...) first, with every part inline, one component per line.",
        "Writing order inside Song: knobs, then DrumPattern, then bar by bar: that bar's Chords, its bass Notes, its piano (melody) Notes.",
      ],
    },
    {
      name: "Controls",
      components: ["Knob", "Toggle"],
      notes: ["Name controls after feelings from the prompt, never technical terms."],
    },
    {
      name: "Music",
      components: ["DrumPattern", "Chord", "Note"],
      notes: [
        "Repeat a DrumPattern instead of writing hits one by one.",
        "Times are bar (1-based) and beat (1 to 4.75) in 4/4.",
      ],
    },
  ],
});
