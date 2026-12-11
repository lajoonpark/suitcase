"use client";

import Link from "next/link";
import styles from "@/app/components/suitcase.module.css";

export default function TapeError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className={styles.noTape}>
      <h1 className={styles.emptyTitle}>This tape can&apos;t be reached right now.</h1>
      <p>Try again in a moment, or head back to the studio.</p>
      <div className={styles.transport}>
        <button type="button" className={styles.button} onClick={() => retry()}>
          Try again
        </button>
        <Link href="/" className={styles.quietButton}>
          Go to the studio
        </Link>
      </div>
    </main>
  );
}
