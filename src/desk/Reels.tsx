"use client";

import { useRef } from "react";
import type { Timeline } from "@/music/timeline";
import { useBandFrame, type BandClock } from "@/room/useBandFrame";
import styles from "./desk.module.css";

const DEG_PER_BEAT = 48;

function Reel({ cx }: { cx: number }) {
  return (
    <g data-reel={cx}>
      <circle cx={cx} cy="38" r="30" className={styles.reel} />
      {[0, 120, 240].map((a) => (
        <circle key={a} cx={(cx + 17 * Math.cos((a * Math.PI) / 180)).toFixed(2)} cy={(38 + 17 * Math.sin((a * Math.PI) / 180)).toFixed(2)} r="7.5" className={styles.reelHole} />
      ))}
      <circle cx={cx} cy="38" r="5" className={styles.reelHub} />
    </g>
  );
}

/** Tape reels: they turn with the song, faster when the tempo goes up, and stop when it stops. */
export function Reels({ timeline, clock }: { timeline: Timeline; clock: BandClock }) {
  const root = useRef<SVGSVGElement>(null);
  useBandFrame(timeline, clock, ({ beat, playing }) => {
    if (!playing) return;
    root.current?.querySelectorAll<SVGGElement>("[data-reel]").forEach((reel) => {
      reel.setAttribute("transform", `rotate(${((beat * DEG_PER_BEAT) % 360).toFixed(1)} ${reel.dataset.reel} 38)`);
    });
  });
  return (
    <svg ref={root} className={styles.reels} viewBox="0 0 168 84" aria-hidden="true">
      <rect x="2" y="2" width="164" height="80" rx="9" className={styles.reelPlate} />
      <path d="M44 69C70 82 98 82 124 69" className={styles.tapePath} />
      <Reel cx={42} />
      <Reel cx={126} />
      <rect x="74" y="60" width="20" height="13" rx="3" className={styles.reelHead} />
    </svg>
  );
}
