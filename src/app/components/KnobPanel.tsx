"use client";

import { Renderer } from "@openuidev/react-lang";
import { library } from "@/lang/library";
import styles from "./suitcase.module.css";

interface KnobPanelProps {
  source: string;
  streaming: boolean;
  children?: React.ReactNode;
}

/** Renders the model's OpenUI answer: the song header and its knobs. Notes render nothing here. */
export function KnobPanel({ source, streaming, children }: KnobPanelProps) {
  return (
    <aside className={styles.panel} aria-label="Song">
      {source ? (
        <Renderer library={library} response={source} isStreaming={streaming} />
      ) : (
        <p className={styles.panelEmpty}>The song&apos;s controls appear here, made for your prompt.</p>
      )}
      {children}
    </aside>
  );
}
