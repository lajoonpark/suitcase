import { cache } from "react";
import { findTape, tapeStore } from "@/server/tapes";
import type { SharedTape } from "@/tape/tape";

/** The tape of this page. Looked up once per request, however many parts of the page ask. */
export const tapeBehind = cache(async (id: string): Promise<SharedTape | null> => {
  const store = await tapeStore();
  return store && findTape(store, id);
});
