import { create } from "zustand";
import type { KnobSpec } from "@/music/types";

/** The most controls the desk holds at once. Opening controls only leave when the song switches style. */
export const MAX_CONTROLS = 5;
/** The most new controls one direction can bring. */
export const MAX_NEW_CONTROLS = 2;

interface KnobState {
  knobs: KnobSpec[];
  /** performance.now() of the last release; 0 before any. */
  lastReleaseAt: number;
  /** performance.now() of the last time a control was taken hold of; 0 before any. */
  grabbedAt: number;
  setKnobs(knobs: KnobSpec[]): void;
  /** Adopt up to MAX_NEW_CONTROLS mid-song controls. Returns the labels that landed on the desk. */
  addKnobs(knobs: KnobSpec[]): string[];
  setValue(label: string, value: number): void;
  grab(label: string): void;
  release(label: string): void;
}

const MAX_LABEL_CHARS = 80;

const clampFor = (knob: KnobSpec, v: number) =>
  knob.kind === "toggle" ? (v ? 1 : 0) : Math.min(100, Math.max(0, Number.isFinite(v) ? v : 50));

const trimLabel = (label: string) => label.slice(0, MAX_LABEL_CHARS);
const sameLabel = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const useKnobStore = create<KnobState>((set) => ({
  knobs: [],
  lastReleaseAt: 0,
  grabbedAt: 0,
  setKnobs: (knobs) => set({ knobs: knobs.map((k) => ({ ...k, label: trimLabel(k.label) })) }),
  addKnobs: (incoming) => {
    const added: string[] = [];
    set((s) => {
      const next = [...s.knobs];
      for (const raw of incoming.slice(0, MAX_NEW_CONTROLS)) {
        const label = trimLabel(raw.label);
        const item = { ...raw, label };
        const index = next.findIndex((k) => sameLabel(k.label, label));
        if (index >= 0) {
          const existing = next[index];
          const tempoRest = existing.kind === item.kind ? existing.tempoRest : undefined;
          next[index] = { ...existing, kind: item.kind, levers: item.levers, value: clampFor(item, item.value), tempoRest };
          continue;
        }
        if (next.length >= MAX_CONTROLS) {
          const oldest = next.findIndex((k) => k.added);
          if (oldest < 0) continue;
          next.splice(oldest, 1);
        }
        next.push({ ...item, value: clampFor(item, item.value), added: true });
        added.push(label);
      }
      return { knobs: next };
    });
    return added;
  },
  setValue: (label, value) =>
    set((s) => ({ knobs: s.knobs.map((k) => (k.label === label ? { ...k, value: clampFor(k, value) } : k)) })),
  grab: () => set({ grabbedAt: performance.now() }),
  release: () => set({ lastReleaseAt: performance.now() }),
}));
