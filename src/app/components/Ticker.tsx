"use client";

import { useSyncExternalStore } from "react";
import type { SongSession } from "@/song/session";
import styles from "./suitcase.module.css";

/** As much of the tape as fits across the widest beam. */
const TAPE_CHARS = 220;

const nothing = () => null;

/**
 * The model's own answer, character for character as it streams in, with the
 * bars it is for. Nothing here is staged: while the strip stands still, the AI
 * isn't writing.
 */
export function Ticker({ session }: { session: SongSession }) {
  const writing = useSyncExternalStore(session.subscribeWriting, session.getWriting, nothing);
  if (!writing) return <span className={styles.tickerSpace} />;
  const { fromBar, toBar, text, done } = writing;
  return (
    <div className={styles.ticker} data-writing={!done || undefined} aria-hidden="true">
      <span className={styles.tickerLabel}>
        {done ? "wrote" : "writing"} bars {fromBar}–{toBar}
      </span>
      <span className={styles.tickerTape}>
        <code>{text.replace(/\s+/g, " ").slice(-TAPE_CHARS)}</code>
      </span>
    </div>
  );
}
