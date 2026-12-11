"use client";

import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from "react";
import styles from "./suitcase.module.css";

interface SheetProps {
  open: boolean;
  title: string;
  onClose(): void;
  children: ReactNode;
}

/** Safari has no closedby yet: there, a click beside the sheet closes it through this. */
function closeFromBeside(e: MouseEvent<HTMLDialogElement>) {
  if (e.target === e.currentTarget && !("closedBy" in HTMLDialogElement.prototype)) e.currentTarget.close();
}

/** A sheet of studio paper over the room. Esc, the Close button and a click beside it all put it away. */
export function Sheet({ open, title, onClose, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className={styles.dialog} closedby="any" onClick={closeFromBeside} onClose={onClose} aria-labelledby={titleId}>
      <div className={styles.dialogBody}>
        <div className={styles.sheetHead}>
          <h2 id={titleId} className={styles.dialogTitle}>
            {title}
          </h2>
          <button type="button" className={styles.quietButton} onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
