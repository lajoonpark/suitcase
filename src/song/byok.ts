import { ComposeError, composeStream } from "./stream";
import type { ComposeFn } from "./session";

const STORAGE_KEY = "suitcase.byok";

/** The visitor's own OpenRouter key. It only ever lives in this browser. */
export function readByokKey(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

export function saveByokKey(key: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, key);
  } catch {
    // Storage blocked (private mode): the key just isn't remembered.
  }
}

export function clearByokKey(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** composeStream plus the stored key; a rejected key is forgotten. */
export const composeWithKey: ComposeFn = async function* (req, signal) {
  const byokKey = readByokKey() ?? undefined;
  try {
    yield* composeStream({ ...req, byokKey }, signal);
  } catch (err) {
    if (err instanceof ComposeError && err.code === "bad_key") clearByokKey();
    throw err;
  }
};

export const NEEDS_KEY_CODES = new Set(["quota", "free_tier_closed", "bad_key", "no_credits"]);
