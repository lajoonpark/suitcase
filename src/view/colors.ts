import type { Instrument } from "@/music/types";

/** Instrument colors live as CSS custom properties on :root (see globals.css). */
export const INSTRUMENT_COLOR_VARS: Record<Instrument, string> = {
  piano: "--color-piano",
  guitar: "--color-guitar",
  bass: "--color-bass",
  drums: "--color-drums",
};

const FALLBACK: Record<Instrument, string> = {
  piano: "#ffb547",
  guitar: "#3fd8c4",
  bass: "#a184ff",
  drums: "#ff6f7d",
};

export interface StagePalette {
  instruments: Record<Instrument, string>;
  bg: string;
  bg2: string;
  grid: string;
  keyWhite: string;
  keyBlack: string;
  ink: string;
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
    bg: read("--stage-bg", "#0a0b12"),
    bg2: read("--stage-bg-2", "#12101f"),
    grid: read("--stage-grid", "rgba(255,255,255,0.045)"),
    keyWhite: read("--key-white", "#e8e4ee"),
    keyBlack: read("--key-black", "#1d1b29"),
    ink: read("--ink", "#efeaf8"),
  };
}
