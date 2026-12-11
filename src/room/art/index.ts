import type { ComponentType } from "react";
import type { Sound } from "@/band/sounds";
import { Bass, BASS_STRINGS } from "./Bass";
import { DrumMachine } from "./DrumMachine";
import { Brushes, Drums } from "./Drums";
import { ELECTRIC_STRINGS, ElectricGuitar } from "./ElectricGuitar";
import { Guitar, GUITAR_STRINGS } from "./Guitar";
import { Harp, HARP_STRINGS } from "./Harp";
import { MusicBox } from "./MusicBox";
import { Piano } from "./Piano";
import { SynthBass } from "./SynthBass";
import { UPRIGHT_STRINGS, UprightBass } from "./UprightBass";
import { Violin, VIOLIN_STRINGS } from "./Violin";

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
  "music box": { Art: MusicBox },
  violin: { Art: Violin, strings: VIOLIN_STRINGS },
  "acoustic guitar": { Art: Guitar, strings: GUITAR_STRINGS },
  "electric guitar": { Art: ElectricGuitar, strings: ELECTRIC_STRINGS },
  harp: { Art: Harp, strings: HARP_STRINGS },
  "electric bass": { Art: Bass, strings: BASS_STRINGS },
  "upright bass": { Art: UprightBass, strings: UPRIGHT_STRINGS },
  "synth bass": { Art: SynthBass },
  "drum kit": { Art: Drums },
  brushes: { Art: Brushes },
  "drum machine": { Art: DrumMachine },
};
