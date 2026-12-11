import { create } from "zustand";
import { useBandStore } from "@/band/bandStore";
import type { Lever, MixState } from "@/music/types";
import { useKnobStore } from "./knobStore";
import { applyLevers, NO_TRIMS, type Trims } from "./levers";

interface TrimState {
  /** What the listener's hand on the faders adds to the knobs. */
  trims: Trims;
  setTrim(lever: Lever, value: number): void;
  resetTrim(lever: Lever): void;
  setAll(trims: Trims): void;
  resetAll(): void;
}

export const useTrimStore = create<TrimState>((set) => ({
  trims: NO_TRIMS,
  setTrim: (lever, value) => set((s) => ({ trims: { ...s.trims, [lever]: value } })),
  resetTrim: (lever) => set((s) => ({ trims: { ...s.trims, [lever]: 0 } })),
  setAll: (trims) => set({ trims }),
  resetAll: () => set({ trims: NO_TRIMS }),
}));

/** Everything that shapes the sound: the feeling knobs, the faders, and how loud each player is, if they play at all. */
export const deskMix = (): MixState => ({
  ...applyLevers(useKnobStore.getState().knobs, useTrimStore.getState().trims),
  out: useBandStore.getState().out,
  volumes: useBandStore.getState().volumes,
});

/** The same, for a component that shows it. */
export function useDeskMix(): MixState {
  const knobs = useKnobStore((s) => s.knobs);
  const trims = useTrimStore((s) => s.trims);
  const out = useBandStore((s) => s.out);
  const volumes = useBandStore((s) => s.volumes);
  return { ...applyLevers(knobs, trims), out, volumes };
}
