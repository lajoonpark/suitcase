"use client";

import { useEffect, useRef } from "react";
import type { Effect } from "@/audio/effects";
import { isNight, useCurios } from "./curios";

/** A cat that has slept through this much of one song stretches and turns over. */
export const NAP_SEC = 10 * 60;
/** Between strikes in a storm (ms). */
const BOLT_GAP = { min: 7000, spread: 9000 };
/** The first strike comes soon after the rain comes in. */
const FIRST_BOLT_MS = 1200;
/** How long thunder takes to arrive after the flash: close by. */
const THUNDER_DELAY = { min: 0.15, spread: 0.6 };

interface Studio {
  /** Play a sound from the room. */
  effect(effect: Effect, delaySec?: number): void;
  /** Rain pours while there is a storm, whatever the knobs say. */
  setStorm(on: boolean): void;
  /** Rattle the studio, after `delayMs`. */
  shake(delayMs: number): void;
  /** Whether the back window shows the night sky now. */
  dusk(): boolean;
  /** Whether the band is playing at this moment. */
  playing(): boolean;
  /** A song is on: the storm only lasts as long as it does. */
  rolling: boolean;
}

/** What goes on in the studio around the band: the clock on the wall, the weather, and what everything sounds like. */
export function useStudio({ effect, setStorm, shake, dusk, playing, rolling }: Studio): void {
  const studio = useRef({ effect, setStorm, shake, dusk, playing });
  useEffect(() => {
    studio.current = { effect, setStorm, shake, dusk, playing };
  });

  // The hour, checked now and then.
  useEffect(() => {
    const look = () => useCurios.getState().setNight(isNight(new Date()));
    look();
    const timer = setInterval(look, 60_000);
    return () => clearInterval(timer);
  }, []);

  // Each thing makes its own sound.
  useEffect(
    () =>
      useCurios.subscribe((s, prev) => {
        const { effect, setStorm, shake, dusk } = studio.current;
        if (s.cat !== prev.cat && (s.cat === "hiss" || s.cat === "meow")) effect(s.cat);
        if (s.sky > prev.sky) effect(dusk() ? "twinkle" : "chirp", 0.2);
        if (s.fuse > prev.fuse) effect("fuse");
        if (s.storm !== prev.storm) setStorm(s.storm);
        if (s.bolts > prev.bolts) {
          const delay = THUNDER_DELAY.min + Math.random() * THUNDER_DELAY.spread;
          effect("thunder", delay);
          shake(delay * 1000);
        }
      }),
    [],
  );

  // No song, no storm.
  useEffect(() => {
    if (!rolling) useCurios.getState().clearSkies();
  }, [rolling]);

  // Lightning, now and then, for as long as the storm lasts.
  const storm = useCurios((s) => s.storm);
  useEffect(() => {
    if (!storm) return;
    let timer = setTimeout(function strike() {
      useCurios.getState().strike();
      timer = setTimeout(strike, BOLT_GAP.min + Math.random() * BOLT_GAP.spread);
    }, FIRST_BOLT_MS);
    return () => clearTimeout(timer);
  }, [storm]);

  // A long song: the cat stirs.
  useEffect(() => {
    if (!rolling) return;
    let slept = 0;
    const timer = setInterval(() => {
      if (!studio.current.playing()) return;
      if (++slept < NAP_SEC) return;
      slept = 0;
      useCurios.getState().stretch();
    }, 1000);
    return () => clearInterval(timer);
  }, [rolling]);
}
