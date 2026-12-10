import { latestBar, parseProgram } from "@/lang/parse";
import type { ComposeRequest } from "@/lang/prompt";
import { useKnobStore } from "@/levers/knobStore";
import { expandAll } from "@/music/expand";
import type { Timeline } from "@/music/timeline";
import type { SongHeader } from "@/music/types";

/** What the session needs from the audio engine (AudioEngine implements it). */
export interface PlaybackEngine {
  play(timeline: Timeline, header: SongHeader): void;
  stop(): void;
  nowBeat(): number;
  bpm(): number;
}

export type ComposeFn = (req: ComposeRequest, signal: AbortSignal) => AsyncIterable<string>;

export interface SessionError {
  status: number;
  code: string;
  message: string;
  kind?: string;
}

export type SessionState = "idle" | "streaming" | "playing" | "error";

interface Deps {
  timeline: Timeline;
  engine: PlaybackEngine;
  compose: ComposeFn;
}

function toSessionError(err: unknown): SessionError {
  const e = err as Partial<SessionError> & { message?: string };
  return {
    status: typeof e?.status === "number" ? e.status : 0,
    code: typeof e?.code === "string" ? e.code : "unknown",
    message: typeof e?.message === "string" ? e.message : "Something went wrong.",
    kind: typeof e?.kind === "string" ? e.kind : undefined,
  };
}

/** Orchestrates one song at a time: compose, (later) rewrite and continue. */
export class SongSession {
  state: SessionState = "idle";
  /** The original program; the knob panel renders this. */
  source = "";
  prompt = "";
  header: SongHeader | null = null;
  error?: SessionError;
  /** Bumped on every observable change (for useSyncExternalStore). */
  version = 0;

  private composeAbort: AbortController | null = null;
  private listeners = new Set<() => void>();

  constructor(private deps: Deps) {}

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getVersion = (): number => this.version;

  async compose(prompt: string): Promise<void> {
    this.composeAbort?.abort();
    const controller = new AbortController();
    this.composeAbort = controller;
    const { timeline, engine, compose } = this.deps;

    engine.stop();
    timeline.clear();
    useKnobStore.getState().setKnobs([]);
    this.prompt = prompt;
    this.source = "";
    this.header = null;
    this.error = undefined;
    this.state = "streaming";
    this.changed();

    let playing = false;
    let knobsFinal = false;
    const absorb = (done: boolean) => {
      const program = parseProgram(this.source, done);
      if (program.header && !this.header) this.header = program.header;
      if (!knobsFinal) {
        const partsStarted = program.drums.length + program.chords.length + program.notes.length > 0;
        if (program.knobs.length !== useKnobStore.getState().knobs.length) useKnobStore.getState().setKnobs(program.knobs);
        knobsFinal = partsStarted || done;
      }
      timeline.add(expandAll(program));
      timeline.markStreamPosition(latestBar(program), done);
      if (!playing && this.header && timeline.completeThroughBar >= 1 && timeline.all().length > 0) {
        playing = true;
        engine.play(timeline, this.header);
      }
    };

    try {
      for await (const chunk of compose({ mode: "new", prompt }, controller.signal)) {
        if (controller.signal.aborted) return;
        this.source += chunk;
        absorb(false);
        this.changed();
      }
      if (controller.signal.aborted) return;
      absorb(true);
      this.state = this.header && playing ? "playing" : "error";
      if (this.state === "error") {
        this.error = { status: 0, code: "empty", message: "The model did not write a song. Try again." };
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      this.state = "error";
      this.error = toSessionError(err);
    } finally {
      if (this.composeAbort === controller) this.composeAbort = null;
      if (!controller.signal.aborted) this.changed();
    }
  }

  /** AI rewrite of upcoming bars after a knob release (Task 10). */
  rewrite(): void {}

  /** Ask for 8 more bars (Task 10). */
  continue(): void {}

  private changed(): void {
    this.version++;
    for (const fn of this.listeners) fn();
  }
}
