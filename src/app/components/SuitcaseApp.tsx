"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AudioEngine } from "@/audio/engine";
import { renderPlan } from "@/audio/render";
import { useBandStore } from "@/band/bandStore";
import { useKnobStore } from "@/levers/knobStore";
import { parkedFaders } from "@/levers/levers";
import { deskMix, useTrimStore } from "@/levers/trimStore";
import { exportMidi, songFileName } from "@/midi/export";
import { Desk } from "@/desk/Desk";
import { Faders } from "@/desk/Faders";
import { Meters } from "@/desk/Meters";
import { Reels } from "@/desk/Reels";
import { Timeline } from "@/music/timeline";
import type { SongHeader } from "@/music/types";
import { isMeow, rainAsk, useCurios } from "@/room/curios";
import { roomLight } from "@/room/light";
import { Players } from "@/room/Players";
import { Room } from "@/room/Room";
import { Spots } from "@/room/Spots";
import { useStudio } from "@/room/useStudio";
import { SongHeaderContext } from "@/song/liveHeader";
import { SongSession } from "@/song/session";
import { composeStream } from "@/song/stream";
import { useShelf } from "@/tape/shelf";
import { handOver, ShareError, shareTape } from "@/tape/share";
import { fingerprint, MAX_PROGRAM_CHARS, newTapeId, tapeTitle, type SharedTape } from "@/tape/tape";
import { Stage } from "@/view/Stage";
import { KnobPanel } from "./KnobPanel";
import { EXAMPLE_PROMPTS, PromptBar } from "./PromptBar";
import { Shelf } from "./Shelf";
import { TakeHome } from "./TakeHome";
import { Ticker } from "./Ticker";
import styles from "./suitcase.module.css";

/** Bars arrive in bursts. A song is put on the shelf once its newest ones have settled. */
const SAVE_AFTER_MS = 250;
/** How long a new knob falls before it hits the desk: `drop-in` in globals.css lands 60% of the way through 520 ms. */
const KNOB_LANDS_MS = 310;
/** The studio rattles: a hard jolt down, then it settles. */
const THUD: Keyframe[] = [
  { transform: "none" },
  { transform: "translate(0, 7px)", offset: 0.12 },
  { transform: "translate(-4px, -3px)", offset: 0.32 },
  { transform: "translate(3px, 2px)", offset: 0.52 },
  { transform: "translate(-1px, -1px)", offset: 0.74 },
  { transform: "none" },
];

/** Shake everything on screen but the open sheets, once the band has taken a direction in. */
function thud(app: HTMLElement | null, delay: number) {
  if (!app || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  for (const part of app.querySelectorAll<HTMLElement>(":scope > :not(dialog)")) {
    part.animate?.(THUD, { duration: 420, delay, easing: "ease-out" });
  }
}

function download(bytes: Uint8Array, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function statusText(session: SongSession, ended: boolean, replaying: boolean): string {
  if (session.state === "streaming") return session.header ? "The band is writing…" : "Listening to your prompt…";
  if (session.state === "error") return session.error?.message ?? "Something went wrong.";
  if (session.notice) {
    if (ended) return session.notice.message;
    return `${session.notice.message} ${session.live ? "The current take keeps playing." : "The band plays out what it has."}`;
  }
  if (session.state !== "playing") return "";
  if (ended) return session.live ? "The band is picking it up again…" : "That's the song. Play it again, or keep going.";
  if (session.onTape) return `On tape: “${session.prompt}”`;
  if (session.ending) return replaying ? "Playing it again" : "Bringing it home…";
  if (!session.direction) return "Playing until you end it";
  if (session.heeding) return `The band is working on “${session.direction}”…`;
  const invite = session.newControls.length > 1 ? ". Try the new controls." : session.newControls.length === 1 ? ". Try the new knob." : "";
  return `Heard: “${session.direction}”${invite}`;
}

interface SuitcaseAppProps {
  /** The tape this page was opened for, from a link. */
  shared?: { id?: string; tape: SharedTape };
}

export function SuitcaseApp({ shared }: SuitcaseAppProps) {
  const [prompt, setPrompt] = useState("");
  /** The song that has played to its end. A new or longer song has a new header, so it clears itself. */
  const [endedSong, setEndedSong] = useState<SongHeader | null>(null);
  /** The song that was put on again. Clears itself the same way. */
  const [replayedSong, setReplayedSong] = useState<SongHeader | null>(null);
  const [shelfOpen, setShelfOpen] = useState(false);
  const [takeHomeOpen, setTakeHomeOpen] = useState(false);
  const [sharedDamaged, setSharedDamaged] = useState(false);
  /** The tape the song was last kept on. When it is gone from the shelf, the listener erased it. */
  const keptId = useRef<string | null>(null);
  const appRef = useRef<HTMLDivElement>(null);
  /** The last link made or opened for this session, so off-shelf songs don't mint duplicates. */
  const lastLink = useRef<{ id: string; of: string } | null>(null);
  const { timeline, engine, session } = useMemo(() => {
    const timeline = new Timeline();
    const engine = new AudioEngine();
    const session = new SongSession({ timeline, engine, compose: composeStream });
    return { timeline, engine, session };
  }, []);
  useSyncExternalStore(session.subscribe, session.getVersion, () => 0);

  const cast = useBandStore((s) => s.cast);
  const lastTape = useShelf((s) => s.tapes[0]);

  /** Put the song that is on onto the shelf, over its older self. A tape that is only played stays as it is. */
  const keep = useCallback(() => {
    const { tapeId, onTape, state } = session;
    if (onTape || state === "streaming") return;
    const { tapes, put } = useShelf.getState();
    const older = tapes.find((t) => t.id === tapeId);
    if (!older && keptId.current === tapeId) return; // erased
    const song = session.record();
    if (!song || song.program.length > MAX_PROGRAM_CHARS) return;
    keptId.current = tapeId;
    put({ ...song, id: tapeId, savedAt: Date.now(), ...(older?.link && { link: older.link }) });
  }, [session]);

  useEffect(() => {
    useShelf.getState().open();
    window.addEventListener("pagehide", keep);
    return () => {
      window.removeEventListener("pagehide", keep);
      keep();
    };
  }, [keep]);

  const { header, state, heard } = session;
  useEffect(() => {
    if (heard) thud(appRef.current, session.newControls.length ? KNOB_LANDS_MS : 0);
  }, [heard, session]);

  useEffect(() => {
    if (!header) return;
    const timer = setTimeout(keep, SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [header, state, endedSong, keep]);

  useEffect(() => {
    void engine.preload();
    engine.setOnEnded(() => setEndedSong(session.header));
    const unsubscribeFaders = useTrimStore.subscribe(() => engine.setMix(deskMix()));
    const unsubscribeBand = useBandStore.subscribe((s, prev) => {
      if (s.cast !== prev.cast) engine.setCast(s.cast);
      if (s.out !== prev.out || s.volumes !== prev.volumes) engine.setMix(deskMix());
    });
    const unsubscribe = useKnobStore.subscribe((s, prev) => {
      if (s.knobs !== prev.knobs) engine.setMix(deskMix());
      if (s.grabbedAt !== prev.grabbedAt) session.knobGrabbed();
      if (s.lastReleaseAt !== prev.lastReleaseAt) session.knobReleased();
    });
    return () => {
      unsubscribe();
      unsubscribeFaders();
      unsubscribeBand();
      engine.setOnEnded(null);
      session.dispose();
      engine.stop();
    };
  }, [engine, session]);

  /** Words only a cat would say get an answer from the cat, and cost the band nothing. */
  const answeredByCat = (words: string): boolean => {
    if (!isMeow(words)) return false;
    setPrompt("");
    useCurios.getState().meow();
    return true;
  };

  const compose = (p: string) => {
    if (answeredByCat(p)) return;
    keep();
    useCurios.getState().clearSkies();
    setPrompt(p);
    void engine.start();
    void session.compose(p).then(() => {
      // The field is for talking to the band now, unless the song has to be asked for again.
      if (session.prompt === p && session.live) setPrompt((typed) => (typed === p ? "" : typed));
    });
  };

  const steer = (direction: string) => {
    if (answeredByCat(direction)) return;
    const weather = rainAsk(direction);
    if (weather === "more") useCurios.getState().askedForRain();
    if (weather === "less") useCurios.getState().clearSkies();
    setPrompt("");
    session.steer(direction);
  };

  const stopNow = () => {
    session.stopNow();
    setEndedSong(session.header);
  };

  const playAgain = () => {
    if (!session.header) return;
    setEndedSong(null);
    setReplayedSong(session.header);
    void engine.start();
    session.play();
  };

  const playTape = (id: string): boolean => {
    keep();
    const tape = useShelf.getState().tapes.find((t) => t.id === id);
    if (!tape || !session.load(tape, id)) return false;
    keptId.current = id;
    startTape();
    return true;
  };

  const startTape = () => {
    setPrompt("");
    useCurios.getState().clearSkies();
    void engine.start();
    session.play();
  };

  /** Someone else's tape: it gets an id of its own here, and a place on this shelf once it is carried on. */
  const playShared = () => {
    if (!session.load(shared!.tape, newTapeId())) {
      setSharedDamaged(true);
      return;
    }
    const loaded = shared?.id ? session.record() : null;
    lastLink.current = loaded && shared?.id ? { id: shared.id, of: fingerprint(loaded) } : null;
    startTape();
  };

  const keepGoing = () => {
    void engine.start();
    session.continue();
  };

  const takeHome = () => {
    keep();
    setTakeHomeOpen(true);
  };

  const takeLink = async () => {
    const id = session.tapeId;
    const song = session.record();
    if (!song) throw new ShareError("That song can't be shared.");
    const of = fingerprint(song);
    const link = useShelf.getState().tapes.find((t) => t.id === id)?.link ?? (lastLink.current?.of === of ? lastLink.current : undefined);
    const made = shareTape({ ...song, id, savedAt: Date.now(), link }).then(({ id: madeId, url }) => {
      lastLink.current = { id: madeId, of };
      return url;
    });
    const how = await handOver(made, tapeTitle(song.program));
    return { url: await made, how };
  };

  const takeAudio = async () => {
    const header = session.header!;
    download(await engine.render(session.notes(), header, deskMix(), cast), songFileName(header.title, "wav"), "audio/wav");
  };

  const takeMidi = async () => {
    const header = session.header!;
    download(exportMidi(session.notes(), header, deskMix(), cast), songFileName(header.title, "mid"), "audio/midi");
  };

  const ended = endedSong !== null && endedSong === session.header;
  const replaying = replayedSong !== null && replayedSong === session.header;
  const hasSong = session.state !== "idle";
  const hasTake = session.state === "playing";
  const onAir = hasTake && session.live && !session.ending && !ended;
  const rolling = !!session.header && !ended && (session.state === "playing" || session.state === "streaming");
  const status = statusText(session, ended, replaying);
  /** The AI has been asked something and hasn't answered yet. */
  const thinking = session.state === "streaming" || session.heeding;

  useStudio({
    effect: (effect, delaySec) => engine.effect(effect, delaySec),
    setStorm: (on) => engine.setStorm(on),
    shake: (delayMs) => thud(appRef.current, delayMs),
    dusk: () => roomLight(engine.currentMix(), session.header?.scale ?? "").dusk,
    playing: () => engine.isPlaying(),
    rolling,
  });

  return (
    <div ref={appRef} className={styles.app}>
      <header className={styles.beam}>
        <h1 className={styles.wordmark}>Suitcase</h1>
        <p className={styles.tagline}>a band in your suitcase</p>
        <Ticker session={session} />
        <button type="button" className={styles.tapesButton} onClick={() => setShelfOpen(true)}>
          <svg viewBox="0 0 30 20" aria-hidden="true">
            <path d="M3 1.5h24a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H3A1.5 1.5 0 0 1 1.5 17V3A1.5 1.5 0 0 1 3 1.5Z" />
            <path d="M8 18.5l2-4h10l2 4" />
            <circle cx="10" cy="8.5" r="2.6" />
            <circle cx="20" cy="8.5" r="2.6" />
          </svg>
          <span>Tapes</span>
        </button>
        <span className={styles.recording} data-on={rolling || undefined} aria-hidden="true">
          Recording
        </span>
      </header>

      <main className={styles.glass} aria-label="The band, through the studio glass" data-thinking={thinking || undefined}>
        <Room timeline={timeline} clock={engine} scale={session.header?.scale ?? ""} cast={cast} />
        <div className={styles.notes}>
          <Stage
            timeline={timeline}
            getNowBeat={() => engine.nowBeat()}
            getBpm={() => engine.bpm()}
            getMix={() => engine.currentMix()}
          />
        </div>
        <Spots />
        {session.header && <Players onNote={() => session.bandChanged()} />}
        {!hasSong && shared && (
          <div className={styles.emptyState}>
            <h2 className={styles.emptyTitle}>{tapeTitle(shared.tape.program)}</h2>
            <div className={styles.sharedTape}>
              <p className={styles.sharedWords}>Made from “{shared.tape.prompt}”</p>
              <button type="button" className={styles.button} onClick={playShared}>
                Play the tape
              </button>
              {sharedDamaged && <p role="alert">This tape is damaged and can&apos;t be played.</p>}
            </div>
          </div>
        )}
        {!hasSong && !shared && (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>Type a feeling. The band plays it.</p>
            <ul className={styles.examples}>
              {EXAMPLE_PROMPTS.slice(0, lastTape ? -1 : undefined).map((x) => (
                <li key={x}>
                  <button type="button" className={styles.exampleNote} onClick={() => compose(x)}>
                    {x}
                  </button>
                </li>
              ))}
              {lastTape && (
                <li>
                  <button type="button" className={styles.exampleNote} onClick={() => playTape(lastTape.id) || setShelfOpen(true)}>
                    Pick up “{tapeTitle(lastTape.program)}”
                  </button>
                </li>
              )}
            </ul>
          </div>
        )}
      </main>

      <Desk
        talk={
          <>
            <PromptBar value={prompt} onChange={setPrompt} onCompose={compose} onSteer={onAir ? steer : undefined} hasSong={hasSong}>
              <p
                className={styles.status}
                role="status"
                aria-live="polite"
                data-error={session.state === "error" || !!session.notice || undefined}
                data-thinking={thinking || undefined}
              >
                {status}
              </p>
            </PromptBar>
            <div className={styles.transport}>
              <Reels timeline={timeline} clock={engine} />
              {onAir && (
                <button type="button" className={styles.quietButton} onClick={() => session.end()}>
                  End song
                </button>
              )}
              {hasTake && (session.ending || session.onTape) && !ended && (
                <button type="button" className={styles.quietButton} onClick={stopNow}>
                  Stop now
                </button>
              )}
              {hasTake && !session.live && (ended || !session.ending || session.onTape || replaying) && (
                <button type="button" className={styles.quietButton} onClick={keepGoing}>
                  Keep going
                </button>
              )}
              {hasTake && !session.live && ended && (
                <button type="button" className={styles.quietButton} onClick={playAgain}>
                  Play again
                </button>
              )}
            </div>
          </>
        }
        song={
          <SongHeaderContext value={session.header}>
            <KnobPanel source={session.source} streaming={session.state === "streaming"} />
          </SongHeaderContext>
        }
        faders={<Faders parked={parkedFaders(timeline.all())} />}
        machine={
          <>
            <Meters timeline={timeline} clock={engine} />
            {hasTake && (
              <div className={styles.export}>
                <button type="button" className={styles.button} onClick={takeHome}>
                  Take it home
                </button>
                <p className={styles.exportHint}>A link, audio, or MIDI.</p>
              </div>
            )}
          </>
        }
      />

      <Shelf open={shelfOpen} onClose={() => setShelfOpen(false)} onPlay={playTape} />
      {header && (
        <TakeHome
          open={takeHomeOpen}
          cut={takeHomeOpen && renderPlan(session.notes(), header, deskMix()).cut}
          onClose={() => setTakeHomeOpen(false)}
          words={[session.prompt, session.direction].filter((w): w is string => !!w)}
          onLink={takeLink}
          onAudio={takeAudio}
          onMidi={takeMidi}
        />
      )}
    </div>
  );
}
