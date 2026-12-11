import { create } from "zustand";
import type { Lever, MixState } from "@/music/types";
import { useKnobStore } from "./knobStore";
import { applyLevers, NO_TRIMS, type Trims } from "./levers";

interface TrimState {
  /** What the listener's hand on the faders adds to the knobs. */
  trims: Trims;
  setTrim(lever: Lever, value: number): void;
  resetTrim(lever: Lever): void;
  resetAll(): void;
}

export const useTrimStore = create<TrimState>((set) => ({
  trims: NO_TRIMS,
  setTrim: (lever, value) => set((s) => ({ trims: { ...s.trims, [lever]: value } })),
  resetTrim: (lever) => set((s) => ({ trims: { ...s.trims, [lever]: 0 } })),
  resetAll: () => set({ trims: NO_TRIMS }),
}));

/** Everything the desk does to the sound: the feeling knobs plus the faders. */
export const deskMix = (): MixState => applyLevers(useKnobStore.getState().knobs, useTrimStore.getState().trims);

/** The same, for a component that shows it. */
export function useDeskMix(): MixState {
  const knobs = useKnobStore((s) => s.knobs);
  const trims = useTrimStore((s) => s.trims);
  return applyLevers(knobs, trims);
}
