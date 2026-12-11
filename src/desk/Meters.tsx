"use client";

import { useRef } from "react";
import { CHAIR_NAMES } from "@/band/sounds";
import type { Timeline } from "@/music/timeline";
import type { Instrument } from "@/music/types";
import { meterLevels } from "@/room/pose";
import { useBandFrame, type BandClock } from "@/room/useBandFrame";
import styles from "./desk.module.css";

const ORDER: readonly Instrument[] = ["bass", "guitar", "piano", "drums"];
const REST_DEG = -46;
const SWEEP_DEG = 92;
/** How much of the gap a needle closes per frame: quick up, lazy down. */
const RISE = 0.4;
const FALL = 0.09;

/** One needle per player, in the same order as the room. */
export function Meters({ timeline, clock }: { timeline: Timeline; clock: BandClock }) {
  const root = useRef<HTMLUListElement>(null);
  const shown = useRef<Record<Instrument, number>>({ bass: 0, guitar: 0, piano: 0, drums: 0 });

  useBandFrame(timeline, clock, ({ pose, mix }) => {
    const levels = meterLevels(pose, mix.volumes);
    root.current?.querySelectorAll<SVGGElement>("[data-needle]").forEach((needle) => {
      const name = needle.dataset.needle as Instrument;
      const gap = levels[name] - shown.current[name];
      if (Math.abs(gap) < 0.002) return;
      shown.current[name] += gap * (gap > 0 ? RISE : FALL);
      needle.setAttribute("transform", `rotate(${(REST_DEG + SWEEP_DEG * shown.current[name]).toFixed(2)} 48 58)`);
    });
  });

  return (
    <ul ref={root} className={styles.meters} aria-hidden="true">
      {ORDER.map((name) => (
        <li key={name} className={styles.meter}>
          <svg viewBox="0 0 96 62">
            <rect x="2" y="2" width="92" height="58" rx="7" className={styles.meterFace} />
            <path d="M18 34A42 42 0 0 1 78 34" className={styles.meterArc} />
            <path d="M65 24A42 42 0 0 1 78 34" className={styles.meterHot} />
            <g data-needle={name} transform={`rotate(${REST_DEG} 48 58)`}>
              <path d="M48 58V17" className={styles.needle} />
            </g>
            <circle cx="48" cy="59" r="6" className={styles.meterPivot} />
          </svg>
          <span className={styles.meterLabel} data-instrument={name}>
            {CHAIR_NAMES[name]}
          </span>
        </li>
      ))}
    </ul>
  );
}
