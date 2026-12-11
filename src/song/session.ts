import { useBandStore } from "@/band/bandStore";
import { castFrom, chairOf, playersOf } from "@/band/sounds";
import { formatBars } from "@/lang/format";
import { songMemory } from "@/lang/memory";
import { parseProgram, streamBar, type ParsedProgram } from "@/lang/parse";
import { MAX_EARLIER, MAX_SECTION_BARS, OPENING_BARS, type ComposeRequest } from "@/lang/prompt";
import { MAX_CONTROLS, MAX_NEW_CONTROLS, useKnobStore } from "@/levers/knobStore";
import { useTrimStore } from "@/levers/trimStore";
import { expandAll } from "@/music/expand";
import { BEATS_PER_BAR, barOf, LEAD_IN_BEATS } from "@/music/pitch";
import type { Timeline } from "@/music/timeline";
import { INSTRUMENTS, type NoteEvent, type SongHeader } from "@/music/types";
import { songProgram } from "@/tape/program";
import { readTape } from "@/tape/read";
import { newTapeId, type SharedTape } from "@/tape/tape";

/** Wait this long after the last knob release before asking for new bars. */
export const STEER_DEBOUNCE_MS = 600;
/** The next section is asked for when the music left is down to the time writing takes plus this. */
const MARGIN_SEC = 1.5;
/** A section must last at least this long, or the band would catch up with the writing. */
const MIN_SECTION_SEC = 3;
/** How long a section takes to write, until we have seen one written. */
const FIRST_GUESS_SEC = 2;
/** A bar this close can no longer be written in time. */
const TOO_LATE_SEC = 0.5;
const POLL_MS = 100;
const RETRY_MS = 800;
const MAX_TRIES = 3;
/** An answer that says nothing for this long has stalled. */
const STALL_MS = 8000;
/** The second time a new song is asked for, nothing better is left to do than wait: the free model can take 12 s to begin. */
const PATIENT_STALL_MS = 25_000;
const ENDING_BARS = 2;

/** Failures that asking again won't fix. */
const REFUSALS = new Set(["quota", "closed", "bad_request"]);

/** What the session needs from the audio engine (AudioEngine implements it). */
export interface PlaybackEngine {
  /** Plays from the silent lead-in bar unless told otherwise. */
  play(timeline: Timeline, header: SongHeader, fromBeat?: number): void;
  /** Rests at the song's start, ready for a new one, unless told to rest past its end. */
  stop(rest?: "start" | "end"): void;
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
}

export type SessionState = "idle" | "streaming" | "playing" | "error";

/** The model's answer, exactly as it is arriving. */
export interface Writing {
  fromBar: number;
  toBar: number;
  text: string;
  done: boolean;
}

interface Deps {
  timeline: Timeline;
  engine: PlaybackEngine;
  compose: ComposeFn;
}

interface Section {
  mode: "next" | "ending";
  fromBar: number;
  toBar: number;
  controller: AbortController;
  /** Some of its music has arrived. */
  landed: boolean;
}

type Listener = () => void;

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
  };
}

/** What the listener has asked for with the controls and of single players. A change means the coming bars should follow. */
function wishes(): string {
  const { notes } = useBandStore.getState();
  return JSON.stringify([useKnobStore.getState().knobs.map((k) => [k.label, k.value]), INSTRUMENTS.map((chair) => notes[chair] ?? null)]);
}

/**
 * The last bar between `fromBar` and `toBar` that these notes cover, or 0.
 * Held notes count for the bars they sound in. Drums only count when there is
 * nothing else: a drum line that runs on past the tune is not a written bar.
 */
function lastBarCovered(events: NoteEvent[], fromBar: number, toBar: number): number {
  const pitched = events.filter((e) => e.instrument !== "drums");
  let last = 0;
  for (const e of pitched.length ? pitched : events) {
    const bar = barOf(e.startBeat);
    if (bar >= fromBar && bar <= toBar) last = Math.max(last, Math.min(toBar, barOf(e.startBeat + e.lengthBeats - 0.01)));
  }
  return last;
}

class Stalled extends Error {}

/** The model's answer, broken off when it says nothing for too long. */
async function* untilStalled(compose: ComposeFn, req: ComposeRequest, signal: AbortSignal, stallMs = STALL_MS): AsyncGenerator<string> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal.addEventListener("abort", stop, { once: true });
  let timer = setTimeout(stop, stallMs);
  try {
    for await (const chunk of compose(req, controller.signal)) {
      clearTimeout(timer);
      yield chunk;
      timer = setTimeout(stop, stallMs);
    }
    if (controller.signal.aborted) throw new Stalled();
  } catch (err) {
    throw controller.signal.aborted && !signal.aborted ? new Stalled() : err;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

const subscriber = (set: Set<Listener>) => (fn: Listener) => {
  set.add(fn);
  return () => {
    set.delete(fn);
  };
};

/**
 * One song at a time, written while it plays. The opening request brings the
 * title, the knobs and the first bars. From then on the next few bars are asked
 * for only when the band is about to need them, so they can follow the knobs
 * and whatever the listener has said by then.
 */
export class SongSession {
  state: SessionState = "idle";
  /** The opening program; the knob panel renders this. */
  source = "";
  prompt = "";
  header: SongHeader | null = null;
  error?: SessionError;
  /** Bumped on every observable change (for useSyncExternalStore). */
  version = 0;
  /** A request failed but the current song keeps playing. */
  notice?: SessionError;
  /** The song goes on: more bars will be written when they are needed. */
  live = false;
  /** The listener has ended the song: it closes with the ending. */
  ending = false;
  /** Which tape this song is. A new one for every song that is composed; none before the first. */
  tapeId = "";
  /** A finished tape is on, and nobody has carried it on yet. */
  onTape = false;
  /** What the model is writing, or wrote last. Has its own subscription: it changes with every chunk. */
  writing: Writing | null = null;
  /** The last thing the listener told the band mid-song. */
  direction: string | undefined;
  /** What they told it before that, oldest first. */
  private earlier: string[] = [];
  /** Labels of the controls the latest direction brought. */
  newControls: string[] = [];
  /** Counts the directions the band has taken in: it goes up when the latest one is first answered. */
  heard = 0;

  private composeAbort: AbortController | null = null;
  private section: Section | null = null;
  private pump: ReturnType<typeof setInterval> | null = null;
  private knobTimer: ReturnType<typeof setTimeout> | null = null;
  private steerNext = false;
  /** Numbered directions: a section is fresh only while the latest number has not been answered or adopted. */
  private directionSeq = 0;
  private answeredDirection = 0;
  private adoptedDirection = 0;
  private tries = 0;
  private retryAt = 0;
  private writingSec = FIRST_GUESS_SEC;
  /** Set while a song that had ended waits for its next bar, to play on from there. */
  private resumeAtBar: number | null = null;
  /** Every bar written so far, as clean OpenUI Lang lines. */
  private written = new Map<number, string[]>();
  /** What the latest bars were asked for with. */
  private settled = "";
  private listeners = new Set<Listener>();
  private writingListeners = new Set<Listener>();

  constructor(private deps: Deps) {}

  subscribe = subscriber(this.listeners);
  getVersion = (): number => this.version;
  subscribeWriting = subscriber(this.writingListeners);
  getWriting = (): Writing | null => this.writing;

  /**
   * Compose a new song. The current song keeps playing until the first chunk
   * of the new one arrives, so a refused request (quota, bad key, outage)
   * leaves it untouched.
   */
  async compose(prompt: string): Promise<void> {
    this.composeAbort?.abort();
    this.dropSection();
    this.knobGrabbed();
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
    let cast = 0;
    const begin = () => {
      started = true;
      knobsFinal = false;
      cast = 0;
      engine.stop();
      timeline.clear();
      useKnobStore.getState().setKnobs([]);
      useTrimStore.getState().resetAll();
      useBandStore.getState().reset();
      this.prompt = prompt;
      this.direction = undefined;
      this.earlier = [];
      this.newControls = [];
      this.directionSeq = 0;
      this.answeredDirection = 0;
      this.adoptedDirection = 0;
      this.source = "";
      this.header = null;
      this.live = false;
      this.ending = false;
      this.tapeId = newTapeId();
      this.onTape = false;
      this.resumeAtBar = null;
      this.written.clear();
    };
    const absorb = (done: boolean, lastTry = false) => {
      const program = parseProgram(this.source, done);
      if (program.header && !this.header) this.header = { ...program.header, bars: OPENING_BARS };
      if (!knobsFinal) {
        const partsStarted = program.drums.length + program.chords.length + program.notes.length > 0;
        if (program.players.length !== cast) {
          cast = program.players.length;
          useBandStore.getState().setCast(castFrom(program.players));
        }
        // The song opens at the tempo the model wrote: where its controls start must not speed it up or slow it down.
        const openingKnobs = program.knobs.slice(0, MAX_CONTROLS).map((k) => ({ ...k, tempoRest: k.value }));
        if (openingKnobs.length !== useKnobStore.getState().knobs.length) useKnobStore.getState().setKnobs(openingKnobs);
        knobsFinal = partsStarted || done;
        if (knobsFinal) this.settled = wishes();
      }
      timeline.add(expandAll(program).filter((e) => barOf(e.startBeat) <= OPENING_BARS));
      const covered = lastBarCovered(timeline.all(), 1, OPENING_BARS);
      timeline.markStreamPosition(done ? covered + 1 : Math.min(streamBar(program), covered + 1), false);
      const playable = timeline.all().some((e) => e.instrument !== "drums") || (lastTry && timeline.all().length > 0);
      if (!playing && this.header && timeline.completeThroughBar >= 1 && playable) {
        playing = true;
        engine.play(timeline, this.header);
      }
      this.show(1, OPENING_BARS, this.source, done);
      if (done && playing) {
        this.setBars(covered);
        this.remember(program, 1, covered);
      }
    };

    try {
      // One more try when the answer never comes, breaks off before it can be
      // played, or is only drums. Drums twice in a row are taken as what was asked for.
      for (const lastTry of [false, true]) {
        if (lastTry && started) begin();
        const askedAt = performance.now();
        try {
          for await (const chunk of untilStalled(compose, { mode: "new", prompt }, controller.signal, lastTry ? PATIENT_STALL_MS : STALL_MS)) {
            if (controller.signal.aborted) return;
            if (!started) begin();
            this.source += chunk;
            absorb(false);
            this.changed();
          }
        } catch (err) {
          const refused = REFUSALS.has(toSessionError(err).code);
          if (controller.signal.aborted || playing || refused || lastTry || (!started && !(err instanceof Stalled))) throw err;
          continue;
        }
        if (controller.signal.aborted) return;
        if (!started) begin();
        absorb(true, lastTry);
        this.writingSec = (performance.now() - askedAt) / 1000;
        if (playing || !this.header) break;
      }
      this.state = this.header && playing ? "playing" : "error";
      if (this.state === "error") {
        this.error = { status: 0, code: "empty", message: "The model did not write a song. Try again." };
      } else {
        this.goLive();
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const error = toSessionError(err);
      if (started ? playing : previousState === "streaming" && engine.isPlaying()) {
        // The opening broke off, but the band is playing: write on from the bars it has.
        this.state = "playing";
        if (!started) this.notice = error;
        this.setBars(Math.max(1, timeline.completeThroughBar));
        this.remember(parseProgram(this.source, true), 1, this.header!.bars);
        this.goLive();
      } else if (!started && previousState === "playing") {
        this.state = previousState; // the song that was playing goes on as before
        this.notice = error;
      } else {
        this.state = "error";
        this.error = error;
      }
    } finally {
      if (this.composeAbort === controller) this.composeAbort = null;
      if (!controller.signal.aborted) this.changed();
    }
  }

  /** Put a finished tape on, with the desk as it was. It plays once play() is called. False when it can't be read. */
  load(tape: SharedTape, id: string): boolean {
    const song = readTape(tape);
    if (!song) return false;
    const { timeline, engine } = this.deps;
    this.composeAbort?.abort();
    this.composeAbort = null;
    this.dropSection();
    this.knobGrabbed();
    this.stopPump();
    engine.stop();
    timeline.clear();
    useKnobStore.getState().setKnobs(song.knobs);
    useTrimStore.getState().setAll(tape.desk.trims);
    useBandStore.getState().load({ ...tape.desk, cast: song.cast });
    timeline.add(song.events);
    timeline.markStreamPosition(0, true);
    this.state = "playing";
    this.error = undefined;
    this.notice = undefined;
    this.prompt = tape.prompt;
    this.direction = tape.direction;
    this.earlier = [];
    this.newControls = [];
    this.directionSeq = 0;
    this.answeredDirection = 0;
    this.adoptedDirection = 0;
    this.header = song.header;
    // Only the desk: OpenUI has no need of thousands of notes that draw nothing.
    this.source = songProgram(song.header, song.cast, song.knobs, []);
    this.written = song.written;
    this.settled = wishes();
    this.live = false;
    this.ending = false;
    this.resumeAtBar = null;
    this.tapeId = id;
    this.onTape = true;
    this.writing = null;
    for (const fn of this.writingListeners) fn();
    this.changed();
    return true;
  }

  /** The notes of every bar that is finished. The one being written stays out of tapes and files. */
  notes(): NoteEvent[] {
    const { header } = this;
    return header ? this.deps.timeline.all().filter((e) => !e.filler && barOf(e.startBeat) <= header.bars) : [];
  }

  /** The song as far as it is written, with the desk as it stands. Null before there is one. */
  record(): SharedTape | null {
    const { header, prompt, direction } = this;
    const events = this.notes();
    if (!header || !events.length) return null;
    const { cast, out, notes, volumes } = useBandStore.getState();
    const knobs = useKnobStore.getState().knobs;
    const added = knobs.filter((k) => k.added).map((k) => k.label);
    const tempoRests = knobs.some((k) => k.tempoRest !== undefined) && knobs.map((k) => k.tempoRest ?? null);
    const program = songProgram(header, cast, knobs, events);
    return {
      v: 1,
      prompt,
      ...(direction && { direction }),
      program,
      desk: { trims: useTrimStore.getState().trims, out, notes, volumes, ...(added.length && { added }), ...(tempoRests && { tempoRests }) },
    };
  }

  /** Play the song that is on from the top. */
  play(): void {
    if (this.header) this.deps.engine.play(this.deps.timeline, this.header);
  }

  /** The listener says something while the song plays: the bars that are not close yet follow it. */
  steer(direction: string): void {
    if (!this.canSteer()) return;
    if (this.direction) this.earlier = [...this.earlier, this.direction].slice(-MAX_EARLIER);
    this.direction = direction;
    this.directionSeq++;
    this.newControls = [];
    this.notice = undefined;
    this.writeAgain();
    this.changed();
  }

  /** A control was taken hold of: wait for its release. */
  knobGrabbed(): void {
    if (this.knobTimer) clearTimeout(this.knobTimer);
    this.knobTimer = null;
  }

  /** A control was released: after a quiet 600 ms, have the coming bars follow it. */
  knobReleased(): void {
    this.knobGrabbed();
    if (!this.canSteer()) return;
    this.knobTimer = setTimeout(() => {
      this.knobTimer = null;
      if (this.canSteer() && wishes() !== this.settled) this.writeAgain();
    }, STEER_DEBOUNCE_MS);
  }

  /** A player was asked for something: the coming bars follow, after the same wait as a knob. */
  bandChanged(): void {
    this.knobReleased();
  }

  /** Bring the song to a close: the band writes an ending and stops after it. */
  end(): void {
    if (!this.live || this.ending) return;
    this.ending = true;
    this.steerNext = false;
    this.notice = undefined;
    this.check();
    this.changed();
  }

  /** Don't wait for the ending. */
  stopNow(): void {
    this.dropSection();
    this.ending = true;
    this.finish();
    this.deps.engine.stop("end");
    this.changed();
  }

  /** Take a song that has ended (or stopped being written) further. */
  continue(): void {
    if (this.state !== "playing" || !this.header || this.live) return;
    const { timeline, engine } = this.deps;
    this.ending = false;
    this.onTape = false;
    this.notice = undefined;
    timeline.markStreamPosition(this.header.bars + 1, false);
    this.resumeAtBar = engine.isPlaying() ? null : this.header.bars + 1;
    this.goLive();
    this.changed();
  }

  /** The page is going away: nothing more is written. */
  dispose(): void {
    this.composeAbort?.abort();
    this.dropSection();
    this.knobGrabbed();
    this.stopPump();
  }

  private goLive(): void {
    this.live = true;
    this.tries = 0;
    this.retryAt = 0;
    this.pump ??= setInterval(() => this.check(), POLL_MS);
    this.check();
  }

  private stopPump(): void {
    if (this.pump) clearInterval(this.pump);
    this.pump = null;
  }

  /** Nothing more will be written: what is there plays to its end. */
  private finish(): void {
    this.live = false;
    this.resumeAtBar = null;
    this.stopPump();
    // Bars that were planned but never written are not part of the song.
    const through = this.deps.timeline.completeThroughBar;
    if (this.header && through < this.header.bars) this.setBars(through);
    this.deps.timeline.markStreamPosition(0, true);
  }

  private dropSection(): void {
    this.section?.controller.abort();
    this.section = null;
    this.steerNext = false;
  }

  /** The latest direction is still being thought over: nothing has come back for it yet. */
  get heeding(): boolean {
    return this.canSteer() && this.directionSeq > Math.max(this.answeredDirection, this.adoptedDirection);
  }

  /** Something has come back for this direction. Only the latest one counts as heard. */
  private hear(turn: number): void {
    if (turn === this.directionSeq && this.heeding) this.heard++;
  }

  private canSteer(): boolean {
    return this.live && !this.ending && this.state === "playing";
  }

  private beatsIn(seconds: number): number {
    return (seconds * this.deps.engine.bpm()) / 60;
  }

  /** Two bars, or four when the tempo makes two too short to stay ahead of. */
  private sectionBars(): number {
    const twoBarsSec = (2 * BEATS_PER_BAR * 60) / this.deps.engine.bpm();
    return twoBarsSec >= Math.max(MIN_SECTION_SEC, this.writingSec * 1.25) ? 2 : MAX_SECTION_BARS;
  }

  /** Runs ten times a second while the song is live: is it time to write the next section? */
  private check(): void {
    if (!this.live || this.section || this.state !== "playing" || performance.now() < this.retryAt) return;
    const { timeline, engine } = this.deps;
    const through = timeline.completeThroughBar;
    const now = engine.nowBeat();
    const beatsLeft = through * BEATS_PER_BAR - now;
    if (!this.ending && beatsLeft > this.beatsIn(this.writingSec + MARGIN_SEC)) return;
    // If the band has been holding on past the last written bar, join it where it is.
    const reachable = engine.isPlaying() ? barOf(now + this.beatsIn(TOO_LATE_SEC)) + 1 : 1;
    const fromBar = Math.max(through + 1, reachable);
    if (this.ending) void this.write("ending", fromBar, fromBar + ENDING_BARS - 1);
    else void this.write("next", fromBar, fromBar + this.sectionBars() - 1);
  }

  /** The listener changed something: write the bars that can still be changed again. */
  private writeAgain(): void {
    const { timeline, engine } = this.deps;
    const current = this.section;
    // Nearly done, or no time left to start over: let it finish and go over it right after.
    const startOverBy = current ? (current.fromBar - 1) * BEATS_PER_BAR - this.beatsIn(this.writingSec + TOO_LATE_SEC) : 0;
    if (current && (current.landed || (engine.isPlaying() && engine.nowBeat() > startOverBy))) {
      this.steerNext = true;
      return;
    }
    if (current) {
      this.dropSection();
      void this.write(current.mode, current.fromBar, current.toBar);
      return;
    }
    const through = timeline.completeThroughBar;
    const fromBar = Math.max(1, barOf(engine.nowBeat() + this.beatsIn(this.writingSec + TOO_LATE_SEC)) + 1);
    // Nothing far enough ahead: the next section is due in a moment and will follow the change.
    if (fromBar <= through) void this.write("next", fromBar, Math.min(fromBar + MAX_SECTION_BARS - 1, Math.max(through, fromBar + 1)));
  }

  private async write(mode: "next" | "ending", fromBar: number, toBar: number): Promise<void> {
    const { timeline, compose } = this.deps;
    const section: Section = { mode, fromBar, toBar, controller: new AbortController(), landed: false };
    this.section = section;
    const { signal } = section.controller;
    const turn = this.directionSeq;
    const fresh = mode === "next" && turn > this.answeredDirection && turn > this.adoptedDirection;
    const askedAt = performance.now();
    const fromBeat = (fromBar - 1) * BEATS_PER_BAR;
    // Bars that already hold something are swapped one by one, so the music never has a hole.
    const rewrite = timeline.all().some((e) => e.startBeat >= fromBeat && !e.filler) ? timeline.beginRewrite(fromBar) : null;
    this.settled = wishes();
    const seen = new Set<string>();
    const arrived: NoteEvent[] = [];
    /** The last bar with music in it so far. An answer for other bars, or a short one, leaves the rest unwritten. */
    let covered = 0;
    let text = "";
    let program: ParsedProgram = parseProgram("", false);
    let adoptedHere = false;
    let seenPlayers = 0;
    let seenKnobs = 0;
    let adoptedKnobs = 0;
    const brought: string[] = [];

    /**
     * Take in the players and controls of an answer to something new. All four
     * players with controls means the song switched style: those controls take
     * the place of everything on the desk. The parser holds the array back until
     * it is closed, so players and controls always arrive here together.
     */
    const adopt = () => {
      if (!fresh || (this.adoptedDirection >= turn && !adoptedHere)) return;
      const switched = new Set(program.players.map(chairOf)).size === INSTRUMENTS.length;
      let changed = false;
      if (program.players.length > seenPlayers) {
        const band = useBandStore.getState();
        for (const sound of program.players.slice(seenPlayers)) band.setSound(sound);
        seenPlayers = program.players.length;
        changed = true;
      }
      if (switched && program.knobs.length > seenKnobs) {
        seenKnobs = program.knobs.length;
        useKnobStore.getState().setKnobs(program.knobs.slice(0, MAX_CONTROLS));
        if (turn === this.directionSeq) this.newControls = useKnobStore.getState().knobs.map((k) => k.label);
        changed = true;
      } else if (program.knobs.length > seenKnobs && adoptedKnobs < MAX_NEW_CONTROLS) {
        const batch = program.knobs.slice(seenKnobs, seenKnobs + (MAX_NEW_CONTROLS - adoptedKnobs));
        seenKnobs = program.knobs.length;
        adoptedKnobs += batch.length;
        const landed = useKnobStore.getState().addKnobs(batch);
        for (const label of landed) if (!brought.includes(label)) brought.push(label);
        if (brought.length && turn === this.directionSeq) this.newControls = [...brought];
        changed = true;
      }
      if (!changed) return;
      adoptedHere = true;
      this.hear(turn);
      this.adoptedDirection = turn;
      this.source = songProgram(this.header!, useBandStore.getState().cast, useKnobStore.getState().knobs, []);
      this.settled = wishes();
      this.changed();
    };

    const absorb = (done: boolean) => {
      program = parseProgram(text, done);
      adopt();
      const freshNotes = expandAll(program).filter((e) => {
        const bar = barOf(e.startBeat);
        if (bar < fromBar || bar > toBar || seen.has(e.id)) return false;
        seen.add(e.id);
        return true;
      });
      if (freshNotes.length) {
        section.landed = true;
        arrived.push(...freshNotes);
        covered = lastBarCovered(arrived, fromBar, toBar);
        if (covered > this.header!.bars) this.setBars(covered);
        if (rewrite) rewrite.add(freshNotes);
        else timeline.add(freshNotes);
      }
      const position = done ? covered + 1 : Math.min(streamBar(program), covered + 1);
      // Never backwards: bars being replaced are complete as they are.
      if (position - 1 > timeline.completeThroughBar) timeline.markStreamPosition(position, false);
      this.show(fromBar, toBar, text, done);
      this.resume();
    };

    try {
      const request: ComposeRequest = {
        mode,
        prompt: this.prompt,
        direction: this.direction,
        ...(this.earlier.length && { earlier: this.earlier }),
        ...(fresh && { fresh: true }),
        context: songMemory(this.header!, this.written, fromBar, toBar, mode === "ending"),
        knobs: this.knobValues(),
        band: this.band(),
        fromBar,
        toBar,
      };
      for await (const chunk of untilStalled(compose, request, signal)) {
        if (signal.aborted) break;
        text += chunk;
        absorb(false);
      }
      if (signal.aborted) {
        rewrite?.abort();
        return;
      }
      absorb(true);
      if (!covered) throw Object.assign(new Error("The band lost its place."), { status: 0, code: "empty" });
      if (turn > this.answeredDirection) {
        this.hear(turn);
        this.answeredDirection = turn;
      }
      rewrite?.commit(covered);
      this.remember(program, fromBar, covered);
      this.tries = 0;
      this.writingSec = (this.writingSec + (performance.now() - askedAt) / 1000) / 2;
      this.section = null;
      if (mode === "ending") this.finish();
    } catch (err) {
      rewrite?.abort();
      if (signal.aborted) return;
      this.section = null;
      const error = toSessionError(err);
      // What did arrive whole stays; the rest is asked for again.
      if (!rewrite) this.remember(program, fromBar, Math.min(toBar, timeline.completeThroughBar));
      this.retryAt = performance.now() + RETRY_MS;
      this.tries++;
      if (REFUSALS.has(error.code) || this.tries >= MAX_TRIES) {
        this.notice = error;
        this.finish();
      }
    }
    if (this.steerNext) {
      this.steerNext = false;
      if (this.canSteer()) this.writeAgain();
    }
    this.check();
    this.changed();
  }

  /** Play on once the first new bar is there, with the last old one as a run-up. */
  private resume(): void {
    const { timeline, engine } = this.deps;
    if (this.resumeAtBar === null || !this.header || timeline.completeThroughBar < this.resumeAtBar) return;
    engine.play(timeline, this.header, (this.resumeAtBar - 1) * BEATS_PER_BAR - LEAD_IN_BEATS);
    this.resumeAtBar = null;
  }

  private setBars(bars: number): void {
    if (!this.header) return;
    this.header = { ...this.header, bars };
    this.deps.engine.setBars(bars);
    this.changed();
  }

  private remember(program: ParsedProgram, fromBar: number, toBar: number): void {
    for (const [bar, lines] of formatBars(program, fromBar, toBar)) this.written.set(bar, lines);
  }

  private band(): ComposeRequest["band"] {
    const { cast, notes } = useBandStore.getState();
    return playersOf(cast).map((sound) => {
      const note = notes[chairOf(sound)];
      return note ? { sound, note } : { sound };
    });
  }

  private knobValues() {
    return useKnobStore.getState().knobs.map((k) => ({
      label: k.label,
      value: k.kind === "toggle" ? k.value * 100 : k.value,
    }));
  }

  private show(fromBar: number, toBar: number, text: string, done: boolean): void {
    this.writing = { fromBar, toBar, text, done };
    for (const fn of this.writingListeners) fn();
  }

  private changed(): void {
    this.version++;
    for (const fn of this.listeners) fn();
  }
}
