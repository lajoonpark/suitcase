import type { ReactNode } from "react";
import styles from "./desk.module.css";

interface DeskProps {
  /** Talking to the band: the prompt and the buttons that run the song. */
  talk: ReactNode;
  /** The AI's song title and feeling knobs. */
  song: ReactNode;
  faders: ReactNode;
  /** Meters, reels and export. */
  machine: ReactNode;
}

/** The mixing desk: an olive enamel console between walnut ends. */
export function Desk({ talk, song, faders, machine }: DeskProps) {
  return (
    <section className={styles.desk} aria-label="Mixing desk">
      <div className={styles.console}>
        <div className={styles.talk}>{talk}</div>
        <div className={styles.song}>{song}</div>
        <div className={styles.faderBay}>{faders}</div>
        <div className={styles.machine}>{machine}</div>
      </div>
    </section>
  );
}
