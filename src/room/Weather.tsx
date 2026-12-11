"use client";

import { memo, type CSSProperties } from "react";
import { useCurios } from "./curios";
import styles from "./room.module.css";

/** The same scene units as the backdrop (see art/Backdrop.tsx). */
const VIEW = "0 0 1600 560";
const W = 1600;
const H = 560;
const FLOOR = 424;
const PANES = "M266 158H334V278H266ZM340 158H406V278H340Z";
/** The moon in the back window, where the backdrop draws it. */
const MOON = "M360 184A17 17 0 1 0 376 206A14 14 0 0 1 360 184Z";

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const rand = seeded(0x5354524d);
/** Rain indoors: streaks over the whole room, in one tile that repeats down. */
const STREAKS = Array.from({ length: 110 }, () => ({ x: -40 + rand() * (W + 80), y: rand() * H, len: 16 + rand() * 20 }));
/** Where drops hit the floor and splash. */
const SPLASHES = Array.from({ length: 18 }, () => ({ x: 40 + rand() * (W - 80), y: FLOOR + 14 + rand() * (H - FLOOR - 30), delay: rand() * 900 }));
/** Where water collects the longer it pours. */
const PUDDLES = [
  { x: 260, y: 500, rx: 90, ry: 12 },
  { x: 820, y: 470, rx: 70, ry: 9 },
  { x: 1300, y: 520, rx: 110, ry: 13 },
];

/** Things that happen in the back window when it's touched, and when lightning strikes. */
export function WindowCurios() {
  const sky = useCurios((s) => s.sky);
  const bolts = useCurios((s) => s.bolts);
  return (
    <svg className={styles.weather} viewBox={VIEW} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <clipPath id="curio-panes">
          <path d={PANES} />
        </clipPath>
      </defs>
      {bolts > 0 && (
        <g key={`bolt-${bolts}`} clipPath="url(#curio-panes)">
          <path className={styles.bolt} d={bolts % 2 ? "M304 154L292 192L308 195L294 232L314 227L300 282" : "M378 154L368 186L384 190L366 226L388 222L372 282"} />
        </g>
      )}
      {sky > 0 && (
        <g key={`sky-${sky}`}>
          <g className={styles.night}>
            <g clipPath="url(#curio-panes)">
              <g className={styles.shootingStar}>
                <path d="M0 0L36 -14" stroke="url(#star-tail)" strokeWidth={3} strokeLinecap="round" />
                <circle r={3.2} fill="#fff6dc" />
                <linearGradient id="star-tail" x1="0" y1="0" x2="36" y2="-14" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor="#fff6dc" />
                  <stop offset="1" stopColor="#fff6dc" stopOpacity="0" />
                </linearGradient>
              </g>
            </g>
            <g className={styles.moonWink}>
              <path d={MOON} fill="#f0dfc0" />
              <path d="M346 196Q350 199.5 354 196M347 205Q351 208 355 204.5" fill="none" stroke="#1f1410" strokeWidth={1.6} strokeLinecap="round" />
              <circle cx={348} cy={201} r={1.8} fill="#e08a7a" opacity={0.8} />
            </g>
          </g>
          <g className={styles.day} clipPath="url(#curio-panes)">
            <g className={styles.bird}>
              <path className={styles.wings} d="M-20 0Q-10 -11 0 0Q10 -11 20 0" fill="none" stroke="#1f1410" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        </g>
      )}
    </svg>
  );
}

/** Rain coming down inside the studio, over the band, with splashes and puddles on the floor. */
export const IndoorRain = memo(function IndoorRain() {
  return (
    <svg className={styles.indoorRain} viewBox={VIEW} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {PUDDLES.map((p, i) => (
        <ellipse key={i} className={styles.puddle} cx={p.x} cy={p.y} rx={p.rx} ry={p.ry} style={{ animationDelay: `${i * 3}s` }} />
      ))}
      {SPLASHES.map((s, i) => (
        <ellipse
          key={i}
          className={styles.splash}
          cx={s.x}
          cy={s.y}
          rx={9}
          ry={3}
          style={{ animationDelay: `${s.delay}ms`, transformOrigin: `${s.x}px ${s.y}px` } as CSSProperties}
        />
      ))}
      <g className={styles.indoorDrops}>
        {[0, -H].map((dy) => (
          <g key={dy} transform={`translate(0 ${dy})`}>
            {STREAKS.map(({ x, y, len }, i) => (
              <line key={i} x1={x} y1={y} x2={x - 5} y2={y + len} />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
});

/** The whole room lights up for a moment, once per strike. */
export function Lightning() {
  const bolts = useCurios((s) => s.bolts);
  if (!bolts) return null;
  return <div key={bolts} className={styles.flash} />;
}
