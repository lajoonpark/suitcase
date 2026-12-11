"use client";

import { useState } from "react";
import styles from "./suitcase.module.css";

interface ExportButtonProps {
  /** Builds the file at click time, so it reflects the current knobs. */
  getFile(): { bytes: Uint8Array; name: string } | null;
}

export function ExportButton({ getFile }: ExportButtonProps) {
  const [saved, setSaved] = useState(false);
  const download = () => {
    const file = getFile();
    if (!file) return;
    const url = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: "audio/midi" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaved(true);
  };
  return (
    <div className={styles.export}>
      <button type="button" className={styles.button} onClick={download}>
        Export for Suno
      </button>
      <p className={styles.exportHint}>
        {saved ? "Saved. Drop it into Suno: Create → + → MIDI (Pro or Premier)." : "A MIDI file to finish in Suno."}
      </p>
    </div>
  );
}
