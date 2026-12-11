"use client";

import { useId, type CSSProperties } from "react";
import { useBandStore, type PlayerNote } from "@/band/bandStore";
import { CHAIR_NAMES, soundsFor } from "@/band/sounds";
import { MAX_VOLUME, type Instrument } from "@/music/types";
import styles from "./players.module.css";

/** Left to right, as they stand in the room. */
const CHAIRS: readonly Instrument[] = ["bass", "guitar", "piano", "drums"];
const NOTES: readonly [PlayerNote, string][] = [
  ["busier", "Busier"],
  ["simpler", "Simpler"],
];

/**
 * A strip of tape at each player's feet. Touch it to swap their instrument, set
 * their volume, or have them rest. `onNote`: they were asked to play differently,
 * which only the AI can do.
 */
export function Players({ onNote }: { onNote(): void }) {
  return (
    <div className={styles.players}>
      {CHAIRS.map((chair) => (
        <Player key={chair} chair={chair} onNote={onNote} />
      ))}
    </div>
  );
}

function Player({ chair, onNote }: { chair: Instrument; onNote(): void }) {
  const id = useId();
  const sound = useBandStore((s) => s.cast[chair]);
  const note = useBandStore((s) => s.notes[chair]);
  const out = useBandStore((s) => s.out.includes(chair));
  const percent = useBandStore((s) => Math.round(s.volumes[chair] * 100));
  const { setSound, setNote, setOut, setVolume } = useBandStore.getState();
  const job = CHAIR_NAMES[chair];

  const direct = (to: PlayerNote) => {
    setNote(chair, note === to ? null : to);
    onNote();
  };

  return (
    <div className={styles.player} data-chair={chair}>
      <button type="button" className={styles.label} popoverTarget={id} aria-label={`Change the ${job} player: ${out ? "sitting out" : sound}`}>
        <span className={styles.tape}>{out ? "sitting out" : sound}</span>
      </button>

      <div id={id} popover="auto" role="dialog" aria-labelledby={`${id}-job`} className={styles.note}>
        <h2 id={`${id}-job`} className={styles.job}>
          {job[0].toUpperCase() + job.slice(1)}
        </h2>

        <div role="radiogroup" aria-label="Instrument" className={styles.sounds}>
          {soundsFor(chair).map((s) => (
            <label key={s} className={styles.sound}>
              <input type="radio" name={`${id}-sound`} checked={s === sound} onChange={() => setSound(s)} />
              {s}
            </label>
          ))}
        </div>

        <div className={styles.volume}>
          <label htmlFor={`${id}-volume`}>Volume</label>
          <input
            id={`${id}-volume`}
            type="range"
            min={0}
            max={MAX_VOLUME * 100}
            step={5}
            value={percent}
            aria-valuetext={`${percent}%`}
            style={{ "--filled": percent / (MAX_VOLUME * 100) } as CSSProperties}
            onChange={(e) => setVolume(chair, Number(e.target.value) / 100)}
            onDoubleClick={() => setVolume(chair, 1)}
          />
          <span aria-hidden="true">{percent}%</span>
        </div>

        <div className={styles.directions}>
          {NOTES.map(([to, text]) => (
            <button key={to} type="button" className={styles.direction} aria-pressed={note === to} onClick={() => direct(to)}>
              {text}
            </button>
          ))}
        </div>

        <label className={styles.rest}>
          <input type="checkbox" role="switch" checked={out} onChange={(e) => setOut(chair, e.target.checked)} />
          Sit this one out
        </label>
      </div>
    </div>
  );
}
