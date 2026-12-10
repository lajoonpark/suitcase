"use client";

import type { FormEvent, ReactNode } from "react";
import styles from "./suitcase.module.css";

export const EXAMPLE_PROMPTS = ["a sad, lonely melody that will make me sad", "an upbeat chase scene", "a warm lo-fi evening"];

interface PromptBarProps {
  value: string;
  onChange(value: string): void;
  onCompose(prompt: string): void;
  hasSong: boolean;
  /** What the band is up to, shown beside the button. */
  children?: ReactNode;
}

/** The only text input in the app: one prompt, no history. */
export function PromptBar({ value, onChange, onCompose, hasSong, children }: PromptBarProps) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const p = value.trim();
    if (p) onCompose(p);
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
        placeholder="rain on a bus window…"
        maxLength={300}
        autoComplete="off"
        enterKeyHint="go"
      />
      <div className={styles.promptRow}>
        <button className={styles.button} type="submit" disabled={!value.trim()}>
          {hasSong ? "New song" : "Play it"}
        </button>
        {children}
      </div>
    </form>
  );
}
