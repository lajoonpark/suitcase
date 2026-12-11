import { create } from "zustand";
import type { Lever } from "@/music/types";
import { NO_TRIMS, type Trims } from "./levers";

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
