import { create } from "zustand";
import type { Instrument } from "@/music/types";
import { chairOf, DEFAULT_CAST, type Cast, type Sound } from "./sounds";

export type PlayerNote = "busier" | "simpler";
/** What the listener asked single players for. */
export type BandNotes = Partial<Record<Instrument, PlayerNote>>;

interface Band {
  cast: Cast;
  /** Players sitting out: their part is still written, but not played. */
  out: readonly Instrument[];
  notes: BandNotes;
}

interface BandState extends Band {
  setCast(cast: Cast): void;
  setSound(sound: Sound): void;
  setNote(chair: Instrument, note: PlayerNote | null): void;
  setOut(chair: Instrument, out: boolean): void;
  load(band: Band): void;
  reset(): void;
}

const USUAL: Band = { cast: DEFAULT_CAST, out: [], notes: {} };

/** Who is in the band right now. The sound, the room, the desk and the AI's requests all read it here. */
export const useBandStore = create<BandState>((set) => ({
  ...USUAL,
  setCast: (cast) => set({ cast }),
  setSound: (sound) => set((s) => ({ cast: { ...s.cast, [chairOf(sound)]: sound } })),
  setNote: (chair, note) =>
    set((s) => {
      const notes = { ...s.notes };
      if (note) notes[chair] = note;
      else delete notes[chair];
      return { notes };
    }),
  setOut: (chair, out) =>
    set((s) => {
      const others = s.out.filter((c) => c !== chair);
      return { out: out ? [...others, chair] : others };
    }),
  load: ({ cast, out, notes }) => set({ cast, out, notes }),
  reset: () => set(USUAL),
}));
