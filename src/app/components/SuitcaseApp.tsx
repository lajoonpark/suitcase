"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AudioEngine } from "@/audio/engine";
import { useKnobStore } from "@/levers/knobStore";
import { applyLevers } from "@/levers/levers";
import { exportMidi, midiFileName } from "@/midi/export";
import { Desk } from "@/desk/Desk";
import { Faders } from "@/desk/Faders";
import { Meters } from "@/desk/Meters";
import { Reels } from "@/desk/Reels";
import { Timeline } from "@/music/timeline";
import type { SongHeader } from "@/music/types";
import { Room } from "@/room/Room";
import { SongSession } from "@/song/session";
import { composeWithKey, NEEDS_KEY_CODES } from "@/song/byok";
import type { SessionError } from "@/song/session";
import { Stage } from "@/view/Stage";
import { ByokDialog } from "./ByokDialog";
import { ExportButton } from "./ExportButton";
import { KnobPanel } from "./KnobPanel";
import { EXAMPLE_PROMPTS, PromptBar } from "./PromptBar";
import styles from "./suitcase.module.css";

function statusText(session: SongSession, ended: boolean): string {
  if (session.state === "streaming") return session.header ? "The band is writing…" : "Listening to your prompt…";
  if (session.state === "error") return session.error?.message ?? "Something went wrong.";
  if (session.notice) {
    // The key dialog says the rest, so keep those short.
    const carriesOn = !ended && !NEEDS_KEY_CODES.has(session.notice.code);
    return carriesOn ? `${session.notice.message} The current take keeps playing.` : session.notice.message;
  }
  if (session.state === "playing") return ended ? "That's the song. Turn a knob, play it again, or keep going." : "Playing";
  return "";
}

export function SuitcaseApp() {
  const [prompt, setPrompt] = useState("");
  /** The song that has played to its end. A new or longer song has a new header, so it clears itself. */
  const [endedSong, setEndedSong] = useState<SongHeader | null>(null);
  const [dismissed, setDismissed] = useState<SessionError | null>(null);
  const [manualKeyDialog, setManualKeyDialog] = useState(false);
  const { timeline, engine, session } = useMemo(() => {
    const timeline = new Timeline();
    const engine = new AudioEngine();
    const session = new SongSession({ timeline, engine, compose: composeWithKey });
    return { timeline, engine, session };
  }, []);
  useSyncExternalStore(session.subscribe, session.getVersion, () => 0);

  useEffect(() => {
    void engine.preload();
    engine.setOnEnded(() => setEndedSong(session.header));
    const unsubscribe = useKnobStore.subscribe((s, prev) => {
      if (s.knobs !== prev.knobs) engine.setMix(applyLevers(s.knobs));
      if (s.grabbedAt !== prev.grabbedAt) session.holdRewrite();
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
    void engine.start();
    void session.compose(p);
  };

  const playAgain = () => {
    if (!session.header) return;
    setEndedSong(null);
    void engine.start();
    engine.play(timeline, session.header, 0);
  };

  const keepGoing = () => {
    void engine.start();
    session.continue();
  };

  // Open the key dialog when the free tier says no or a key was rejected.
  const problem = session.state === "error" ? session.error : session.notice;
  const needsKey = !!problem && NEEDS_KEY_CODES.has(problem.code) && dismissed !== problem;
  const keyDialogOpen = needsKey || manualKeyDialog;

  const closeKeyDialog = () => {
    setManualKeyDialog(false);
    if (problem) setDismissed(problem);
  };

  const keySaved = () => {
    closeKeyDialog();
    if (session.retryPrompt) compose(session.retryPrompt);
    else if (session.notice) session.rewrite();
  };

  const midiFile = () => {
    if (!session.header) return null;
    const mix = applyLevers(useKnobStore.getState().knobs);
    return { bytes: exportMidi(timeline.all(), session.header, mix), name: midiFileName(session.header.title) };
  };

  const ended = endedSong !== null && endedSong === session.header;
  const hasSong = session.state !== "idle";
  const canExtend = session.state === "playing";
  const rolling = !!session.header && !ended && (session.state === "playing" || session.state === "streaming");
  const status = statusText(session, ended);

  return (
    <div className={styles.app}>
      <header className={styles.beam}>
        <h1 className={styles.wordmark}>Suitcase</h1>
        <p className={styles.tagline}>a band in your suitcase</p>
        <span className={styles.recording} data-on={rolling || undefined} aria-hidden="true">
          Recording
        </span>
      </header>

      <main className={styles.glass} aria-label="The band, through the studio glass">
        <Room timeline={timeline} clock={engine} scale={session.header?.scale ?? ""} />
        <div className={styles.notes}>
          <Stage
            timeline={timeline}
            getNowBeat={() => engine.nowBeat()}
            getBpm={() => engine.bpm()}
            getMix={() => engine.currentMix()}
          />
        </div>
        {!hasSong && (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>Type a feeling. The band plays it.</p>
            <ul className={styles.examples}>
              {EXAMPLE_PROMPTS.map((x) => (
                <li key={x}>
                  <button type="button" className={styles.exampleNote} onClick={() => compose(x)}>
                    {x}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>

      <Desk
        talk={
          <>
            <PromptBar value={prompt} onChange={setPrompt} onCompose={compose} hasSong={hasSong}>
              <p className={styles.status} role="status" aria-live="polite" data-error={session.state === "error" || !!session.notice || undefined}>
                {status}
              </p>
            </PromptBar>
            <div className={styles.transport}>
              <Reels timeline={timeline} clock={engine} />
              {canExtend && (
                <button type="button" className={styles.quietButton} onClick={keepGoing}>
                  Keep going
                </button>
              )}
              {canExtend && ended && (
                <button type="button" className={styles.quietButton} onClick={playAgain}>
                  Play again
                </button>
              )}
            </div>
          </>
        }
        song={<KnobPanel source={session.source} streaming={session.state === "streaming"} />}
        faders={<Faders />}
        machine={
          <>
            <Meters timeline={timeline} clock={engine} />
            {canExtend && <ExportButton getFile={midiFile} />}
            <button type="button" className={styles.linkButton} onClick={() => setManualKeyDialog(true)}>
              Your key
            </button>
          </>
        }
      />

      <ByokDialog
        open={keyDialogOpen}
        reason={needsKey && problem?.code !== "bad_key" ? problem!.message : null}
        badKey={needsKey && problem?.code === "bad_key"}
        onClose={closeKeyDialog}
        onSaved={keySaved}
      />
    </div>
  );
}
