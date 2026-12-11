import Link from "next/link";
import styles from "@/app/components/suitcase.module.css";

export default function NoTape() {
  return (
    <main className={styles.noTape}>
      <h1 className={styles.emptyTitle}>This tape isn&apos;t here.</h1>
      <p>Links last a year, or this one was copied without its end.</p>
      <Link href="/" className={styles.button}>
        Go to the studio
      </Link>
    </main>
  );
}
