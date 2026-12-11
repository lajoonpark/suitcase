import type { ReactNode } from "react";
import styles from "../room.module.css";

/** One sheet of an instrument. A named part can be moved on its own without redrawing the others. */
export function Layer({ view, part, children }: { view: string; part?: string; children: ReactNode }) {
  return (
    <svg className={styles.layer} viewBox={view} preserveAspectRatio="xMidYMax meet" data-part={part} aria-hidden="true">
      {children}
    </svg>
  );
}
