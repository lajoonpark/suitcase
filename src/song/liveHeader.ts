import { createContext } from "react";
import type { MixState, SongHeader } from "@/music/types";

/** What the tape on the desk says: the tempo you hear and the bars written so far, not what the song opened with. */
export function liveHeader(header: SongHeader, mix: MixState): { bpm: number; bars: number } {
  return { bpm: Math.round(header.bpm * mix.tempoScale), bars: header.bars };
}

/** The song as it stands now, for the title OpenUI draws from the opening answer. */
export const SongHeaderContext = createContext<SongHeader | null>(null);
