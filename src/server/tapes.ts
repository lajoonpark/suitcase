import { randomInt } from "node:crypto";
import { sharedTapeSchema, type SharedTape } from "@/tape/tape";
import { getRedis, type QuotaRedis } from "./quota";

export const TAPE_ID = /^[0-9A-Za-z]{10}$/;
export const TAPE_TTL_SECONDS = 365 * 24 * 60 * 60;

const LETTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
/** Nobody should find someone's song by trying: there are 62^10 of these. */
const newId = () => Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join("");

export type TapeStore = Pick<QuotaRedis, "get" | "set">;

const keyOf = (id: string) => `tape:${id}`;

export async function saveTape(store: TapeStore, tape: SharedTape): Promise<string> {
  const id = newId();
  await store.set(keyOf(id), tape, { ex: TAPE_TTL_SECONDS });
  return id;
}

/** The tape behind a link, or null when there is none. */
export async function findTape(store: TapeStore, id: string): Promise<SharedTape | null> {
  if (!TAPE_ID.test(id)) return null;
  return sharedTapeSchema.safeParse(await store.get(keyOf(id))).data ?? null;
}

/** On globalThis, so links made in development outlive a code change. */
const development = globalThis as typeof globalThis & { suitcaseTapes?: Map<string, unknown> };

function memoryStore(): TapeStore {
  const tapes = (development.suitcaseTapes ??= new Map());
  return {
    get: async <T>(key: string) => (tapes.get(key) ?? null) as T | null,
    set: async (key, value) => tapes.set(key, value),
  };
}

/** Where shared tapes are kept. Null when there is nowhere: production without Redis. */
export async function tapeStore(): Promise<TapeStore | null> {
  return (await getRedis()) ?? (process.env.NODE_ENV === "production" ? null : memoryStore());
}
