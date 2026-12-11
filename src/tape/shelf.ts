import { create } from "zustand";
import { storedTape, type Tape } from "./tape";

export const SHELF_SIZE = 30;
const STORAGE_KEY = "suitcase.tapes";

interface ShelfState {
  /** Newest first. */
  tapes: Tape[];
  /** Read what this browser has kept. */
  open(): void;
  /** Add a tape, or replace the one with its id, at the front. */
  put(tape: Tape): void;
  erase(id: string): void;
}

/** Storage is full or blocked: the tapes live in memory only, for as long as the page is open. */
let memoryOnly = false;

function read(): Tape[] | null {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(kept) ? kept.flatMap((t) => storedTape(t) ?? []).slice(0, SHELF_SIZE) : [];
  } catch (err) {
    return err instanceof SyntaxError ? [] : null;
  }
}

/** Keep as many as fit, the newest first. */
function write(tapes: Tape[]): Tape[] {
  for (let kept = tapes; kept.length || !tapes.length; kept = kept.slice(0, -1)) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
      memoryOnly = false;
      return kept;
    } catch {
      if (kept.length <= 1) break;
    }
  }
  memoryOnly = true;
  return tapes;
}

/** Every song played in this browser, kept in this browser. */
export const useShelf = create<ShelfState>((set, get) => {
  /** Another window may have added to the shelf since. */
  const current = () => (memoryOnly ? null : read()) ?? get().tapes;
  return {
    tapes: [],
    open: () => set({ tapes: current() }),
    put: (tape) => set({ tapes: write([tape, ...current().filter((t) => t.id !== tape.id)].slice(0, SHELF_SIZE)) }),
    erase: (id) => set({ tapes: write(current().filter((t) => t.id !== id)) }),
  };
});
