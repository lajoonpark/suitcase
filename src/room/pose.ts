import { DRUM_MIDI } from "@/music/expand";
import type { Instrument, NoteEvent, Volumes } from "@/music/types";

/** How much each part of the band is moving right now, 0 (at rest) to 1. */
export interface BandPose {
  bass: number;
  guitar: number;
  piano: number;
  kick: number;
  snare: number;
  hat: number;
  /** Piano pitches being held down, low to high. */
  keys: number[];
}

type Voice = Exclude<keyof BandPose, "keys">;

/** Seconds for a hit to settle to about a third. */
const DECAY_SEC: Record<Voice, number> = { bass: 0.7, guitar: 0.7, piano: 0.5, kick: 0.12, snare: 0.12, hat: 0.12 };
/** A pitched note comes to rest this long after it ends. */
const RELEASE_SEC = 0.15;
const REST = 0.005;

function voiceOf(e: NoteEvent): Voice | null {
  if (e.instrument !== "drums") return e.instrument;
  if (e.midi === DRUM_MIDI.kick) return "kick";
  if (e.midi === DRUM_MIDI.snare) return "snare";
  return e.midi === DRUM_MIDI.hat ? "hat" : null;
}

/** Pass events through performed() first, so the band moves on the notes you hear. */
export function bandPose(events: NoteEvent[], nowBeat: number, secPerBeat: number): BandPose {
  const pose: BandPose = { bass: 0, guitar: 0, piano: 0, kick: 0, snare: 0, hat: 0, keys: [] };
  const keys = new Set<number>();
  for (const e of events) {
    const voice = voiceOf(e);
    const age = (nowBeat - e.startBeat) * secPerBeat;
    if (!voice || age < 0) continue;
    const overrun = age - e.lengthBeats * secPerBeat;
    if (voice === "piano" && overrun < 0) keys.add(e.midi);
    const release = e.instrument === "drums" || overrun <= 0 ? 1 : Math.max(0, 1 - overrun / RELEASE_SEC);
    const level = e.velocity * Math.exp(-age / DECAY_SEC[voice]) * release;
    if (level > REST) pose[voice] = Math.max(pose[voice], level);
  }
  pose.keys = [...keys].sort((a, b) => a - b);
  return pose;
}

/** How loud each player is right now, 0 to 1, with their volume where the listener put it. */
export function meterLevels(pose: BandPose, volumes: Volumes): Record<Instrument, number> {
  const at = (chair: Instrument, level: number) => Math.min(1, level * volumes[chair]);
  return {
    piano: at("piano", pose.piano),
    guitar: at("guitar", pose.guitar),
    bass: at("bass", pose.bass),
    drums: at("drums", Math.max(pose.kick, pose.snare, pose.hat)),
  };
}
