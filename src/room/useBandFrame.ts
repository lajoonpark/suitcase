"use client";

import { useEffect, useRef } from "react";
import { performed } from "@/levers/levers";
import type { Timeline } from "@/music/timeline";
import type { MixState, NoteEvent } from "@/music/types";
import { bandPose, type BandPose } from "./pose";

/** The one clock everything on screen reads. AudioEngine implements it. */
export interface BandClock {
  nowBeat(): number;
  bpm(): number;
  isPlaying(): boolean;
  currentMix(): MixState;
}

export interface BandFrame {
  pose: BandPose;
  mix: MixState;
  playing: boolean;
  /** Song position in beats. */
  beat: number;
}

const LOOKBACK_BEATS = 18;
const REST = bandPose([], 0, 1);

/** Calls back once per animation frame with what the band is doing at this moment of the song. */
export function useBandFrame(timeline: Timeline, clock: BandClock, onFrame: (frame: BandFrame) => void): void {
  const callback = useRef(onFrame);
  useEffect(() => {
    callback.current = onFrame;
  }, [onFrame]);

  useEffect(() => {
    let raf = 0;
    const frame = () => {
      const mix = clock.currentMix();
      const playing = clock.isPlaying();
      const now = clock.nowBeat();
      const secPerBeat = 60 / (clock.bpm() || 90);
      const pose = playing
        ? bandPose(
            timeline
              .window(now - LOOKBACK_BEATS, now + 0.01)
              .map((e) => performed(e, mix))
              .filter((e): e is NoteEvent => e !== null),
            now,
            secPerBeat,
          )
        : REST;
      callback.current({ pose, mix, playing, beat: now });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [timeline, clock]);
}
