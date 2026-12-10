"use client";

import { Renderer } from "@openuidev/react-lang";
import { library } from "@/lang/library";
import styles from "./suitcase.module.css";

interface KnobPanelProps {
  source: string;
  streaming: boolean;
}

/** Renders the model's OpenUI answer: the song title and its knobs. Notes render nothing here. */
export function KnobPanel({ source, streaming }: KnobPanelProps) {
  if (source) return <Renderer library={library} response={source} isStreaming={streaming} />;
  return <p className={styles.panelEmpty}>Your song&apos;s own knobs land here.</p>;
}
