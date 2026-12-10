import type { Instrument } from "@/music/types";

/** Instrument colors live as CSS custom properties on :root (see globals.css). */
export const INSTRUMENT_COLOR_VARS: Record<Instrument, string> = {
  piano: "--color-piano",
  guitar: "--color-guitar",
  bass: "--color-bass",
  drums: "--color-drums",
};

const FALLBACK: Record<Instrument, string> = {
  piano: "#f5b53f",
  guitar: "#4fcab6",
  bass: "#b58ae6",
  drums: "#fb7a5c",
};

export interface StagePalette {
  instruments: Record<Instrument, string>;
  grid: string;
  bar: string;
  pad: string;
  keyWhite: string;
  keyBlack: string;
  ink: string;
  paper: string;
  /** Handwriting, as on the desk's tape labels. */
  labelFont: string;
}

export function readPalette(el: Element): StagePalette {
  const style = getComputedStyle(el);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const instruments = { ...FALLBACK };
  for (const instrument of Object.keys(INSTRUMENT_COLOR_VARS) as Instrument[]) {
    instruments[instrument] = read(INSTRUMENT_COLOR_VARS[instrument], FALLBACK[instrument]);
  }
  return {
    instruments,
    grid: read("--stage-grid", "rgba(240,223,192,0.07)"),
    bar: read("--stage-bar", "rgba(240,223,192,0.16)"),
    pad: read("--pad", "#3a2219"),
    keyWhite: read("--key-white", "#f5e8cd"),
    keyBlack: read("--key-black", "#2a1812"),
    ink: read("--ink", "#1f1410"),
    paper: read("--paper", "#f0dfc0"),
    labelFont: read("--font-hand", "cursive"),
  };
}
