"use client";

import type { FormEvent } from "react";
import styles from "./suitcase.module.css";

export const EXAMPLE_PROMPTS = ["a sad, lonely melody that will make me sad", "an upbeat chase scene", "a warm lo-fi evening"];

interface PromptBarProps {
  value: string;
  onChange(value: string): void;
  onCompose(prompt: string): void;
  hasSong: boolean;
}

/** The only text input in the app: one prompt, no history. */
export function PromptBar({ value, onChange, onCompose, hasSong }: PromptBarProps) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const p = value.trim();
    if (p) onCompose(p);
  };
  return (
    <form className={styles.promptBar} onSubmit={submit} aria-label="Compose a song">
      <input
        className={styles.promptInput}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Describe a feeling…"
        maxLength={300}
        aria-label="Describe a feeling"
        autoComplete="off"
        enterKeyHint="go"
      />
      <button className={styles.composeButton} type="submit" disabled={!value.trim()}>
        {hasSong ? "New song" : "Compose"}
      </button>
    </form>
  );
}
