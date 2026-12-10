import { create } from "zustand";
import type { KnobSpec } from "@/music/types";

interface KnobState {
  knobs: KnobSpec[];
  /** performance.now() of the last release; 0 before any. */
  lastReleaseAt: number;
  setKnobs(knobs: KnobSpec[]): void;
  setValue(label: string, value: number): void;
  release(label: string): void;
}

const clampFor = (knob: KnobSpec, v: number) =>
  knob.kind === "toggle" ? (v ? 1 : 0) : Math.min(100, Math.max(0, Number.isFinite(v) ? v : 50));

export const useKnobStore = create<KnobState>((set) => ({
  knobs: [],
  lastReleaseAt: 0,
  setKnobs: (knobs) => set({ knobs }),
  setValue: (label, value) =>
    set((s) => ({ knobs: s.knobs.map((k) => (k.label === label ? { ...k, value: clampFor(k, value) } : k)) })),
  release: () => set({ lastReleaseAt: performance.now() }),
}));
