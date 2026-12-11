"use client";

import { useBandStore } from "@/band/bandStore";
import { useCurios } from "./curios";
import styles from "./room.module.css";

/** The scene and the piano's drawing, in the same units as art/Backdrop.tsx and art/Piano.tsx. */
const SCENE = "0 0 1600 560";
const PIANO = "0 0 480 410";

/**
 * Places in the room that answer a touch. The room is under the falling notes, so
 * they sit over the glass, lined up with the drawings: the back window, and in the
 * melody's chair the cat and the mug. Pointer only: they are surprises, not controls.
 */
export function Spots() {
  const sound = useBandStore((s) => s.cast.piano);
  const { pokeCat, puff, touchSky } = useCurios.getState();
  return (
    <div className={styles.spots} aria-hidden="true">
      <svg viewBox={SCENE} preserveAspectRatio="xMidYMax slice">
        <path className={styles.spot} d="M262 154H410V282H262Z" data-spot="window" onClick={touchSky} />
      </svg>
      {sound !== "violin" && (
        <div className={styles.piano}>
          <svg viewBox={PIANO} preserveAspectRatio="xMidYMax meet">
            {sound === "upright piano" ? (
              <>
                <ellipse className={styles.spot} cx={364} cy={42} rx={72} ry={38} data-spot="cat" onClick={pokeCat} />
                <path className={styles.spot} d="M70 22H122V60H70Z" data-spot="mug" onClick={puff} />
              </>
            ) : (
              <ellipse className={styles.spot} cx={246} cy={356} rx={72} ry={38} data-spot="cat" onClick={pokeCat} />
            )}
          </svg>
        </div>
      )}
    </div>
  );
}
