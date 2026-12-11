"use client";

import { useState } from "react";
import { Sheet } from "./Sheet";
import styles from "./suitcase.module.css";

interface TakeHomeProps {
  open: boolean;
  /** The song is longer than an audio file can be. */
  cut: boolean;
  onClose(): void;
  onAudio(): Promise<void>;
  onMidi(): Promise<void>;
}

const NEWS = { making: "Making the file…", saved: "Saved to your downloads.", failed: "That didn't work. Try again." };

/** The song as a file. */
export function TakeHome({ open, cut, onClose, onAudio, onMidi }: TakeHomeProps) {
  const [news, setNews] = useState<keyof typeof NEWS | null>(null);
  const making = news === "making";

  const make = (file: () => Promise<void>) => async () => {
    if (making) return;
    setNews("making");
    try {
      await file();
      setNews("saved");
    } catch {
      setNews("failed");
    }
  };

  const close = () => {
    if (!making) setNews(null);
    onClose();
  };

  return (
    <Sheet open={open} title="Take it home" onClose={close}>
      <ul className={styles.takeaways}>
        <li>
          <button type="button" className={styles.button} aria-disabled={making} onClick={make(onAudio)}>
            Audio file
          </button>
          <p>{cut ? "A WAV of the first 10 minutes." : "A WAV, with the desk as it is now."}</p>
        </li>
        <li>
          <button type="button" className={styles.button} aria-disabled={making} onClick={make(onMidi)}>
            MIDI for Suno
          </button>
          <p>Drop it into Suno: Create → + → MIDI (Pro or Premier).</p>
        </li>
      </ul>
      <p className={styles.sheetNews} role="status">
        {news && NEWS[news]}
      </p>
    </Sheet>
  );
}
