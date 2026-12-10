"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AudioEngine } from "@/audio/engine";
import { useKnobStore } from "@/levers/knobStore";
import { applyLevers } from "@/levers/levers";
import { Timeline } from "@/music/timeline";
import { SongSession } from "@/song/session";
import { composeStream } from "@/song/stream";
import { Stage } from "@/view/Stage";
import { KnobPanel } from "./KnobPanel";
import { EXAMPLE_PROMPTS, PromptBar } from "./PromptBar";
import styles from "./suitcase.module.css";

function statusText(session: SongSession, ended: boolean): string {
  if (session.state === "streaming") return session.header ? "The band is writing…" : "Listening to your prompt…";
  if (session.state === "error") return session.error?.message ?? "Something went wrong.";
  if (session.notice) return `${session.notice.message} The current take keeps playing.`;
  if (session.state === "playing") return ended ? "That's the song. Turn a knob, play it again, or keep going." : "Playing";
  return "";
}

export function SuitcaseApp() {
  const [prompt, setPrompt] = useState("");
  const [ended, setEnded] = useState(false);
  const { timeline, engine, session } = useMemo(() => {
    const timeline = new Timeline();
    const engine = new AudioEngine();
    const session = new SongSession({ timeline, engine, compose: composeStream });
    return { timeline, engine, session };
  }, []);
  useSyncExternalStore(session.subscribe, session.getVersion, () => 0);

  useEffect(() => {
    void engine.preload();
    engine.setOnEnded(() => setEnded(true));
    const unsubscribe = useKnobStore.subscribe((s, prev) => {
      if (s.knobs !== prev.knobs) engine.setMix(applyLevers(s.knobs));
      if (s.lastReleaseAt !== prev.lastReleaseAt) session.rewrite();
    });
    return () => {
      unsubscribe();
      engine.setOnEnded(null);
      engine.stop();
    };
  }, [engine, session]);

  const compose = (p: string) => {
    setPrompt(p);
    setEnded(false);
    void engine.start();
    void session.compose(p);
  };

  const playAgain = () => {
    if (!session.header) return;
    setEnded(false);
    void engine.start();
    engine.play(timeline, session.header, 0);
  };

  const keepGoing = () => {
    setEnded(false);
    void engine.start();
    session.continue();
  };

  const hasSong = session.state !== "idle";
  const canExtend = session.state === "playing";
  const status = statusText(session, ended);

  return (
    <div className={styles.app}>
      <header className={styles.topBar}>
        <div className={styles.brand}>
          <span className={styles.wordmark}>Suitcase</span>
          <span className={styles.tagline}>a band in your suitcase</span>
        </div>
        <PromptBar value={prompt} onChange={setPrompt} onCompose={compose} hasSong={hasSong} />
      </header>

      <main className={styles.main}>
        <section className={styles.stageWrap} aria-label="Stage">
          <Stage timeline={timeline} getNowBeat={() => engine.nowBeat()} getBpm={() => engine.bpm()} />
          {!hasSong && (
            <div className={styles.emptyState}>
              <p className={styles.emptyTitle}>Type a feeling. The band plays it.</p>
              <p className={styles.emptyHint}>Notes fall onto the keys as they are written. Turn the knobs to reshape them.</p>
              <ul className={styles.examples}>
                {EXAMPLE_PROMPTS.map((x) => (
                  <li key={x}>
                    <button type="button" className={styles.exampleChip} onClick={() => compose(x)}>
                      {x}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className={styles.status} role="status" aria-live="polite" data-error={session.state === "error" || !!session.notice || undefined}>
            {status}
          </p>
        </section>

        <KnobPanel source={session.source} streaming={session.state === "streaming"}>
          {canExtend && (
            <div className={styles.actions}>
              {ended && (
                <button type="button" className={styles.secondaryButton} onClick={playAgain}>
                  Play again
                </button>
              )}
              <button type="button" className={styles.secondaryButton} onClick={keepGoing}>
                Keep going
              </button>
            </div>
          )}
        </KnobPanel>
      </main>
    </div>
  );
}
