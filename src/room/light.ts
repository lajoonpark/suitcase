import { brightnessOf } from "@/levers/levers";
import type { MixState } from "@/music/types";

/** What the mix does to the room. lamps, haze and beam are 0..1; motion scales how far instruments move. */
export interface RoomLight {
  lamps: number;
  haze: number;
  motion: number;
  /** Evening in the back window (minor-sounding scales), late sun otherwise. */
  dusk: boolean;
  /** Light falling in through that window: the moon shows in a dark room, the sun in a bright one. */
  beam: number;
}

const MIN_LAMPS = 0.25;
const MIN_BEAM = 0.3;
const DUSK_SCALES = /minor|aeolian|dorian|phrygian|locrian/i;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function roomLight(mix: MixState, scale: string): RoomLight {
  // Undo applyLevers' curves to get back to how far each setting is turned, 0..1.
  const brightness = (brightnessOf(mix.filterHz) + 1) / 2;
  const dusk = DUSK_SCALES.test(scale);
  return {
    lamps: MIN_LAMPS + (1 - MIN_LAMPS) * brightness,
    haze: clamp((mix.reverbWet - 0.1) / 0.4, 0, 1),
    motion: clamp(10 ** (mix.gainDb / 40), 0.6, 1.3),
    dusk,
    beam: MIN_BEAM + (1 - MIN_BEAM) * (dusk ? 1 - brightness : brightness),
  };
}
