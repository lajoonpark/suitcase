"use client";

import { useEffect, useState } from "react";
import { useShelf } from "@/tape/shelf";
import { tapeFacts, tapeTitle, type Tape } from "@/tape/tape";
import { Sheet } from "./Sheet";
import styles from "./suitcase.module.css";

interface ShelfProps {
  open: boolean;
  onClose(): void;
  /** False when the tape can't be read. */
  onPlay(id: string): boolean;
}

const day = (time: number) => new Date(time).toLocaleDateString(undefined, { dateStyle: "medium" });

/** Every song played in this browser, to play again or carry on. */
export function Shelf({ open, onClose, onPlay }: ShelfProps) {
  const tapes = useShelf((s) => s.tapes);
  const [damaged, setDamaged] = useState<string | null>(null);
  const [erased, setErased] = useState<Tape | null>(null);

  useEffect(() => {
    if (open) useShelf.getState().open(); // another window may have added some
  }, [open]);

  const close = () => {
    setDamaged(null);
    setErased(null);
    onClose();
  };

  const play = (tape: Tape) => {
    setErased(null);
    if (onPlay(tape.id)) close();
    else setDamaged(tapeTitle(tape.program));
  };

  const erase = (tape: Tape) => {
    useShelf.getState().erase(tape.id);
    setDamaged(null);
    setErased(tape);
  };

  const putBack = () => {
    if (erased) useShelf.getState().put(erased);
    setErased(null);
  };

  return (
    <Sheet open={open} title="The tape shelf" onClose={close}>
      {tapes.length ? (
        <ul className={styles.tapes}>
          {tapes.map((tape) => {
            const title = tapeTitle(tape.program);
            return (
              <li key={tape.id} className={styles.tape}>
                <div className={styles.tapeLabel}>
                  <h3 className={styles.tapeTitle}>{title}</h3>
                  <p>{tapeFacts(tape.program)}</p>
                  <p>{day(tape.savedAt)}</p>
                </div>
                <button type="button" className={styles.quietButton} aria-label={`Play ${title}`} onClick={() => play(tape)}>
                  Play
                </button>
                <button type="button" className={styles.linkButton} aria-label={`Erase ${title}`} onClick={() => erase(tape)}>
                  Erase
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={styles.dialogLead}>Every song you play lands here.</p>
      )}
      <p className={styles.sheetNews} role="status">
        {damaged && `“${damaged}” is damaged and can't be played.`}
        {erased && `“${tapeTitle(erased.program)}” is erased.`}
        {erased && (
          <button type="button" className={styles.linkButton} onClick={putBack}>
            Put it back
          </button>
        )}
      </p>
      <p className={styles.dialogNote}>Tapes stay in this browser.</p>
    </Sheet>
  );
}
