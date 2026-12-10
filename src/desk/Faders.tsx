"use client";

import { useKnobStore } from "@/levers/knobStore";
import { leverSums } from "@/levers/levers";
import { LEVERS, type Lever } from "@/music/types";
import styles from "./desk.module.css";

/** Short enough for a strip of tape; screen readers get the full name. */
const TAPE: Record<Lever, string> = {
  tempo: "tempo",
  loudness: "loud",
  brightness: "bright",
  space: "space",
  swing: "swing",
  density: "busy",
};

/** 0 (bottom) to 1 (top). Swing only goes up from nothing; density only goes down from full. */
function position(lever: Lever, sum: number): number {
  if (lever === "swing") return Math.max(0, sum);
  if (lever === "density") return 1 + Math.min(0, sum);
  return (sum + 1) / 2;
}

/** What the feeling knobs are really doing: six faders that move by themselves. */
export function Faders() {
  const knobs = useKnobStore((s) => s.knobs);
  const sums = leverSums(knobs);
  return (
    <ul className={styles.faders} aria-label="What your knobs change">
      {LEVERS.map((lever) => {
        const p = position(lever, sums[lever]);
        return (
          <li key={lever} className={styles.fader}>
            <span className={styles.track} aria-hidden="true">
              <span className={styles.cap} style={{ "--p": p } as React.CSSProperties} />
            </span>
            <span className={styles.faderLabel}>
              <span aria-hidden="true">{TAPE[lever]}</span>
              <span className={styles.srOnly}>
                {lever} {Math.round(p * 100)}%
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
