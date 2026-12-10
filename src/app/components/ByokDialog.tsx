"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { clearByokKey, readByokKey, saveByokKey } from "@/song/byok";
import styles from "./suitcase.module.css";

interface ByokDialogProps {
  open: boolean;
  /** Why the dialog opened, shown as its lead line. */
  reason: string | null;
  badKey: boolean;
  onClose(): void;
  onSaved(): void;
}

/** Bring your own OpenRouter key. The key is kept in this browser only. */
export function ByokDialog({ open, reason, badKey, onClose, onSaved }: ByokDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState("");
  const [hasKey, setHasKey] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setHasKey(readByokKey() !== null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = key.trim();
    if (!trimmed) return;
    saveByokKey(trimmed);
    setKey("");
    onSaved();
  };

  const remove = () => {
    clearByokKey();
    setHasKey(false);
  };

  return (
    <dialog ref={ref} className={styles.dialog} onClose={onClose} aria-labelledby="byok-title">
      <form onSubmit={submit} className={styles.dialogBody}>
        <h2 id="byok-title" className={styles.dialogTitle}>
          Bring your own key
        </h2>
        <p className={styles.dialogLead}>
          {reason ?? "Paste an OpenRouter key to compose without the free-tier limits."}
        </p>
        {badKey && (
          <p className={styles.dialogError} role="alert">
            OpenRouter didn&apos;t accept that key. Check it and paste it again.
          </p>
        )}
        <label className={styles.dialogLabel} htmlFor="byok-input">
          OpenRouter API key
        </label>
        <input
          id="byok-input"
          className={styles.promptInput}
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="sk-or-v1-…"
          autoComplete="off"
          spellCheck={false}
        />
        <p className={styles.dialogNote}>
          Get one at{" "}
          <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer">
            openrouter.ai/keys
          </a>
          . Your key stays in this browser. It is sent with each request to compose music and is never stored or
          logged on our server.
        </p>
        <div className={styles.dialogActions}>
          {hasKey && (
            <button type="button" className={styles.linkButton} onClick={remove}>
              Forget my saved key
            </button>
          )}
          <button type="button" className={styles.secondaryButton} onClick={onClose}>
            Not now
          </button>
          <button type="submit" className={styles.composeButton} disabled={!key.trim()}>
            Save and continue
          </button>
        </div>
      </form>
    </dialog>
  );
}
