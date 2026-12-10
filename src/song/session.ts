import { parseProgram, streamBar } from "@/lang/parse";
import type { ComposeRequest } from "@/lang/prompt";
import { useKnobStore } from "@/levers/knobStore";
import { expandAll } from "@/music/expand";
import { BEATS_PER_BAR, barOf, LEAD_IN_BEATS } from "@/music/pitch";
import type { Timeline } from "@/music/timeline";
import type { NoteEvent, SongHeader } from "@/music/types";

/** Wait this long after the last knob release before asking the AI to rewrite. */
export const REWRITE_DEBOUNCE_MS = 600;
/** Leave this much time (seconds) for the rewrite to arrive before its first bar plays. */
const REWRITE_LEAD_SEC = 1.5;
const CONTINUE_BARS = 8;

/** What the session needs from the audio engine (AudioEngine implements it). */
export interface PlaybackEngine {
  /** Plays from the silent lead-in bar unless told otherwise. */
  play(timeline: Timeline, header: SongHeader, fromBeat?: number): void;
  stop(): void;
  nowBeat(): number;
  bpm(): number;
  isPlaying(): boolean;
  setBars(bars: number): void;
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
  // No code means the request never got a structured answer: a dropped connection.
  if (typeof e?.code !== "string") {
    return { status: 0, code: "network", message: "The connection to the band dropped. Try again." };
  }
  return {
    status: typeof e.status === "number" ? e.status : 0,
    code: e.code,
    message: typeof e.message === "string" ? e.message : "Something went wrong.",
    kind: typeof e.kind === "string" ? e.kind : undefined,
  };
}

function knobKey(knobs: { label: string; value: number }[]): string {
  return JSON.stringify(knobs.map((k) => [k.label, k.value]));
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

  /** A request failed but the current song keeps playing. */
  notice?: SessionError;
  /** The prompt of a compose that failed, to retry after a key is added. */
  retryPrompt: string | null = null;

  private composeAbort: AbortController | null = null;
  private followUpAbort: AbortController | null = null;
  private followUpCancel: (() => void) | null = null;
  private rewriteTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingRewrite = false;
  private latestRewrite = "";
  private followUpMode: "rewrite" | "continue" | null = null;
  /** The knob values the music reflects, or is being rewritten to. */
  private settledKnobs = "";
  private listeners = new Set<() => void>();

  constructor(private deps: Deps) {}

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getVersion = (): number => this.version;

  /**
   * Compose a new song. The current song keeps playing until the first chunk
   * of the new one arrives, so a refused request (quota, bad key, outage)
   * leaves it untouched.
   */
  async compose(prompt: string): Promise<void> {
    this.composeAbort?.abort();
    this.cancelFollowUp();
    this.pendingRewrite = false;
    const controller = new AbortController();
    this.composeAbort = controller;
    const { timeline, engine, compose } = this.deps;
    const previousState = this.header ? this.state : null;

    this.error = undefined;
    this.notice = undefined;
    this.state = "streaming";
    this.changed();

    let started = false;
    let playing = false;
    let knobsFinal = false;
    const begin = () => {
      started = true;
      knobsFinal = false;
      engine.stop();
      timeline.clear();
      useKnobStore.getState().setKnobs([]);
      this.prompt = prompt;
      this.source = "";
      this.header = null;
      this.latestRewrite = "";
      this.retryPrompt = null;
    };
    const hasMelodicParts = () => timeline.all().some((e) => e.instrument !== "drums");
    const absorb = (done: boolean, lastTry = false) => {
      const program = parseProgram(this.source, done);
      if (program.header && !this.header) this.header = program.header;
      if (!knobsFinal) {
        const partsStarted = program.drums.length + program.chords.length + program.notes.length > 0;
        if (program.knobs.length !== useKnobStore.getState().knobs.length) useKnobStore.getState().setKnobs(program.knobs);
        knobsFinal = partsStarted || done;
        if (knobsFinal) this.settledKnobs = knobKey(program.knobs);
      }
      const bars = this.header?.bars ?? Infinity;
      timeline.add(expandAll(program).filter((e) => barOf(e.startBeat) <= bars));
      timeline.markStreamPosition(streamBar(program), done);
      const playable = hasMelodicParts() || (lastTry && timeline.all().length > 0);
      if (!playing && this.header && timeline.completeThroughBar >= 1 && playable) {
        playing = true;
        engine.play(timeline, this.header);
      }
    };

    try {
      // Now and then the model writes the drums and nothing else. Ask once more
      // before playing that; twice in a row, take it as what was asked for.
      for (const lastTry of [false, true]) {
        if (lastTry) begin();
        for await (const chunk of compose({ mode: "new", prompt }, controller.signal)) {
          if (controller.signal.aborted) return;
          if (!started) begin();
          this.source += chunk;
          absorb(false);
          this.changed();
        }
        if (controller.signal.aborted) return;
        if (!started) begin();
        absorb(true, lastTry);
        if (playing || timeline.all().length === 0) break;
      }
      this.state = this.header && playing ? "playing" : "error";
      if (this.state === "error") {
        this.error = { status: 0, code: "empty", message: "The model did not write a song. Try again." };
        this.retryPrompt = prompt;
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      this.retryPrompt = prompt;
      const error = toSessionError(err);
      // A song left half-written (by this stream or the one it replaced) plays out what it has.
      if (!started && previousState === "streaming") timeline.markStreamPosition(0, true);
      if (started && playing) timeline.markStreamPosition(0, true);
      if (!started && previousState && (previousState !== "streaming" || engine.isPlaying())) {
        this.state = previousState === "streaming" ? "playing" : previousState;
        this.notice = error;
      } else if (started && playing) {
        this.state = "playing";
        this.notice = error;
      } else {
        this.state = "error";
        this.error = error;
      }
    } finally {
      if (this.composeAbort === controller) this.composeAbort = null;
      if (!controller.signal.aborted) {
        this.changed();
        if (this.pendingRewrite && this.state === "playing") this.rewrite();
      }
    }
  }

  /** A knob was released: after a quiet 600 ms, ask the AI to rewrite the upcoming bars. */
  rewrite(): void {
    if (this.state === "streaming") {
      this.pendingRewrite = true;
      return;
    }
    if (this.state !== "playing") return;
    this.pendingRewrite = false;
    this.holdRewrite();
    if (knobKey(this.knobValues()) === this.settledKnobs) return;
    // The rewrite in flight is for knob values that no longer hold.
    if (this.followUpMode === "rewrite") this.followUpAbort?.abort();
    this.rewriteTimer = setTimeout(() => {
      this.rewriteTimer = null;
      void this.runRewrite();
    }, REWRITE_DEBOUNCE_MS);
  }

  /** A control was taken hold of: wait for its release before rewriting. */
  holdRewrite(): void {
    if (this.rewriteTimer) clearTimeout(this.rewriteTimer);
    this.rewriteTimer = null;
  }

  /** Ask the AI for 8 more bars with the same knobs. */
  continue(): void {
    if (this.state !== "playing" || !this.header) return;
    void this.runContinue();
  }

  private knobValues() {
    return useKnobStore.getState().knobs.map((k) => ({ label: k.label, value: k.value }));
  }

  private cancelFollowUp(): void {
    if (this.rewriteTimer) clearTimeout(this.rewriteTimer);
    this.rewriteTimer = null;
    this.followUpAbort?.abort();
    this.followUpAbort = null;
    this.followUpCancel?.();
    this.followUpCancel = null;
  }

  /**
   * Stream a rewrite or continuation program. `onEvents` receives each event
   * once, limited to [fromBar, toBar]. Resolves to the full text, or null when
   * aborted or failed (failures land in `notice`; the music keeps playing).
   */
  private async streamFollowUp(
    mode: "rewrite" | "continue",
    fromBar: number,
    toBar: number,
    onEvents: (events: NoteEvent[], program: ReturnType<typeof parseProgram>) => void,
  ): Promise<string | null> {
    const controller = new AbortController();
    this.followUpAbort = controller;
    this.followUpMode = mode;
    const seen = new Set<string>();
    let text = "";
    const absorb = (done: boolean) => {
      const program = parseProgram(text, done);
      const fresh = expandAll(program).filter((e) => {
        const bar = barOf(e.startBeat);
        if (bar < fromBar || bar > toBar || seen.has(e.id)) return false;
        seen.add(e.id);
        return true;
      });
      onEvents(fresh, program);
    };
    try {
      const request = {
        mode,
        prompt: this.prompt,
        context: this.latestRewrite ? `${this.source}\n${this.latestRewrite}` : this.source,
        knobs: this.knobValues(),
        fromBar,
        toBar,
      };
      for await (const chunk of this.deps.compose(request, controller.signal)) {
        if (controller.signal.aborted) return null;
        text += chunk;
        absorb(false);
      }
      if (controller.signal.aborted) return null;
      absorb(true);
      return text;
    } catch (err) {
      if (!controller.signal.aborted) {
        this.notice = toSessionError(err);
        this.changed();
      }
      return null;
    } finally {
      if (this.followUpAbort === controller) {
        this.followUpAbort = null;
        this.followUpMode = null;
      }
    }
  }

  private async runRewrite(): Promise<void> {
    const { timeline, engine } = this.deps;
    if (!this.header) return;
    this.cancelFollowUp();
    const leadBeats = (REWRITE_LEAD_SEC * engine.bpm()) / 60;
    // Not playing: the next thing to happen is the whole song from the top.
    const now = engine.isPlaying() ? engine.nowBeat() : -LEAD_IN_BEATS;
    const fromBar = Math.max(1, barOf(now + leadBeats) + 1);
    const toBar = this.header.bars;
    if (fromBar > toBar) return;

    const settledBefore = this.settledKnobs;
    const sent = knobKey(this.knobValues());
    this.settledKnobs = sent;
    const rewrite = timeline.beginRewrite(fromBar);
    this.followUpCancel = () => rewrite.abort();
    this.notice = undefined;
    const text = await this.streamFollowUp("rewrite", fromBar, toBar, (events) => rewrite.add(events));
    if (text === null) {
      rewrite.abort();
      // Not applied, so the same knobs can be asked for again (say, after adding a key).
      if (this.settledKnobs === sent) this.settledKnobs = settledBefore;
      return;
    }
    rewrite.commit();
    this.followUpCancel = null;
    this.latestRewrite = text;
    this.changed();
  }

  private async runContinue(): Promise<void> {
    const { timeline, engine } = this.deps;
    if (!this.header) return;
    this.cancelFollowUp();
    const fromBar = this.header.bars + 1;
    const toBar = this.header.bars + CONTINUE_BARS;
    // If the song has ended by then, its last bar leads into the new ones.
    const resumeBeat = (fromBar - 1) * BEATS_PER_BAR - LEAD_IN_BEATS;
    let grown = false;
    let resumed = false;
    this.notice = undefined;
    // Streaming again: the engine holds the last bar instead of ending while we wait.
    timeline.markStreamPosition(fromBar, false);
    const resume = () => {
      resumed = true;
      if (this.header && !engine.isPlaying()) engine.play(timeline, this.header, resumeBeat);
    };

    const text = await this.streamFollowUp("continue", fromBar, toBar, (events, program) => {
      if (events.length && !grown && this.header) {
        grown = true;
        this.header = { ...this.header, bars: toBar };
        engine.setBars(toBar);
        this.changed();
      }
      timeline.add(events);
      timeline.markStreamPosition(Math.max(streamBar(program), fromBar), false);
      if (!resumed && timeline.completeThroughBar >= fromBar) resume();
    });
    timeline.markStreamPosition(0, true);
    if (text === null) return;
    if (!resumed && grown) resume();
    this.latestRewrite = this.latestRewrite ? `${this.latestRewrite}\n${text}` : text;
    this.changed();
  }

  private changed(): void {
    this.version++;
    for (const fn of this.listeners) fn();
  }
}
