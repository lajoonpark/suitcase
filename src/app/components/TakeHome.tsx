"use client";

import { useState } from "react";
import { ShareError } from "@/tape/share";
import { Sheet } from "./Sheet";
import styles from "./suitcase.module.css";

interface TakeHomeProps {
  open: boolean;
  /** The song is longer than an audio file can be. */
  cut: boolean;
  /** What the listener typed for this song. It goes along with a link. */
  words: string[];
  onClose(): void;
  /** How the link got to the visitor. "blocked": it didn't, the browser is in the way. */
  onLink(): Promise<{ url: string; how: "copied" | "shared" | "blocked" }>;
  onAudio(): Promise<void>;
  onMidi(): Promise<void>;
}

const quote = (words: string[]) => words.map((w) => `“${w}”`).join(" and ");

/** The song as a link or a file. */
export function TakeHome({ open, cut, words, onClose, onLink, onAudio, onMidi }: TakeHomeProps) {
  const [news, setNews] = useState("");
  const [making, setMaking] = useState(false);
  /** The link, when the visitor has to copy it by hand. */
  const [link, setLink] = useState<string | null>(null);

  /** One thing at a time. `make` answers with what to say afterwards. */
  const take = (meanwhile: string, make: () => Promise<string>) => async () => {
    if (making) return;
    setMaking(true);
    setLink(null);
    setNews(meanwhile);
    try {
      setNews(await make());
    } catch (err) {
      setNews(err instanceof ShareError ? err.message : "That didn't work. Try again.");
    }
    setMaking(false);
  };

  const file = (make: () => Promise<void>) => take("Making the file…", () => make().then(() => "Saved to your downloads."));

  const copyLink = take("Making the link…", async () => {
    const { url, how } = await onLink();
    if (how === "blocked") setLink(url);
    return { copied: "Link copied.", shared: "", blocked: "Here is your link:" }[how];
  });

  const close = () => {
    setLink(null);
    if (!making) setNews("");
    onClose();
  };

  return (
    <Sheet open={open} title="Take it home" onClose={close}>
      <ul className={styles.takeaways}>
        <li>
          <button type="button" className={styles.button} aria-disabled={making} onClick={copyLink}>
            Copy a link
          </button>
          <p>Anyone with it can play this song and carry it on. They&apos;ll see your words too: {quote(words)}.</p>
        </li>
        <li>
          <button type="button" className={styles.button} aria-disabled={making} onClick={file(onAudio)}>
            Audio file
          </button>
          <p>{cut ? "A WAV of the first 10 minutes." : "A WAV, with the desk as it is now."}</p>
        </li>
        <li>
          <button type="button" className={styles.button} aria-disabled={making} onClick={file(onMidi)}>
            MIDI for Suno
          </button>
          <p>Drop it into Suno: Create → + → MIDI (Pro or Premier).</p>
        </li>
      </ul>
      <p className={styles.sheetNews} role="status">
        {news}
      </p>
      {link && (
        <input className={styles.promptInput} aria-label="Link to this song" value={link} readOnly autoFocus onFocus={(e) => e.target.select()} />
      )}
    </Sheet>
  );
}
