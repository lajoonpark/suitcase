"use client";

import type { FormEvent, ReactNode } from "react";
import styles from "./suitcase.module.css";

export const EXAMPLE_PROMPTS = ["a sad, lonely melody that will make me sad", "an upbeat chase scene", "a warm lo-fi evening"];

interface PromptBarProps {
  value: string;
  onChange(value: string): void;
  onCompose(prompt: string): void;
  /** Set while a song is being played and written: what is typed steers it. */
  onSteer?: (direction: string) => void;
  hasSong: boolean;
  /** What the band is up to, shown beside the button. */
  children?: ReactNode;
}

/** The only text input in the app: it starts a song, and talks to the band while one plays. No history. */
export function PromptBar({ value, onChange, onCompose, onSteer, hasSong, children }: PromptBarProps) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const p = value.trim();
    if (p) (onSteer ?? onCompose)(p);
  };
  return (
    <form className={styles.promptForm} onSubmit={submit}>
      <label className={styles.promptLabel} htmlFor="feeling">
        Tell the band how it should feel
      </label>
      <input
        id="feeling"
        className={styles.promptInput}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={onSteer ? "now make it hopeful…" : "rain on a bus window…"}
        maxLength={300}
        autoComplete="off"
        enterKeyHint="go"
      />
      <div className={styles.promptRow}>
        <button className={styles.button} type="submit" disabled={!value.trim()}>
          {onSteer ? "Tell the band" : hasSong ? "New song" : "Play it"}
        </button>
        {onSteer && (
          <button className={styles.quietButton} type="button" disabled={!value.trim()} onClick={() => onCompose(value.trim())}>
            New song
          </button>
        )}
        {children}
      </div>
    </form>
  );
}
