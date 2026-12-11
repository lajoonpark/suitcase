import type { ComponentType } from "react";
import type { Sound } from "@/band/sounds";
import { Bass, BASS_STRINGS } from "./Bass";
import { Drums } from "./Drums";
import { Guitar, GUITAR_STRINGS } from "./Guitar";
import { Piano } from "./Piano";

/** Where a string runs when nobody touches it, in its drawing's own units. */
export interface StringLine {
  x: number;
  top: number;
  bottom: number;
}

export interface InstrumentArt {
  Art: ComponentType;
  /** The lines in its `-strings` layer, in order. */
  strings?: readonly StringLine[];
}

/**
 * The drawing for every sound. A drawing fills its chair's place and stands on
 * the floor. What moves is a Layer named after the chair: `piano-body` sways,
 * `piano-strings` bow, `[data-key]` dips (melody, 60 to 84), and for drums
 * `kick`, `snare` and `hat`. Any of them may be missing.
 */
export const ART: Record<Sound, InstrumentArt> = {
  "upright piano": { Art: Piano },
  "music box": { Art: Piano },
  violin: { Art: Piano },
  "acoustic guitar": { Art: Guitar, strings: GUITAR_STRINGS },
  "electric guitar": { Art: Guitar, strings: GUITAR_STRINGS },
  harp: { Art: Guitar, strings: GUITAR_STRINGS },
  "electric bass": { Art: Bass, strings: BASS_STRINGS },
  "upright bass": { Art: Bass, strings: BASS_STRINGS },
  "synth bass": { Art: Bass, strings: BASS_STRINGS },
  "drum kit": { Art: Drums },
  brushes: { Art: Drums },
  "drum machine": { Art: Drums },
};
