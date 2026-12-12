"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import type { Cast } from "@/band/sounds";
import type { Timeline } from "@/music/timeline";
import type { MixState } from "@/music/types";
import { Backdrop, Lamplight, WindowLight } from "./art/Backdrop";
import { ART, type StringLine } from "./art";
import { useCurios } from "./curios";
import { foldIntoPiano } from "./art/Piano";
import { roomLight } from "./light";
import { meterLevels } from "./pose";
import styles from "./room.module.css";
import { useBandFrame, type BandClock } from "./useBandFrame";
import { IndoorRain, Lightning, WindowCurios } from "./Weather";

interface RoomProps {
  timeline: Timeline;
  clock: BandClock;
  /** The song's scale; sets the light in the back window. */
  scale: string;
  cast: Cast;
}

/** Left to right. */
const CHAIRS = ["bass", "guitar", "piano", "drums"] as const;
const KEY_LIT = "#f2b33d";
/** How much of the gap to a new amount of movement closes per frame: about half a second in all. */
const EASE = 0.1;

/** The lamps when the fuse goes: they stutter, die, and come back. Multiples of how bright they were. */
const FLICKER = [1, 0.15, 0.9, 0.05, 0.6, 0, 0, 0.4, 1];
/** Without motion: they dim once and come back. */
const DIM = [1, 0.3, 1];

/** How strings bow and bodies sway in each chair: how far, and how fast they swing with the beat. */
const TOUCH: Record<"bass" | "guitar" | "piano", { bow: number; hum: number; sway: number; swing: number }> = {
  bass: { bow: 9, hum: 34, sway: 1.4, swing: 5 },
  guitar: { bow: 7, hum: 46, sway: 1.6, swing: 6 },
  piano: { bow: 5, hum: 52, sway: 1.2, swing: 4 },
};

/** Strings bow back and forth between their ends, neighbours in opposite directions. */
function pluck(paths: Element[], strings: readonly StringLine[], amount: number) {
  strings.forEach(({ x, top, bottom }, i) => {
    const mid = top + (bottom - top) * 0.62;
    paths[i]?.setAttribute("d", `M${x} ${top}Q${(x + (i % 2 ? -amount : amount)).toFixed(2)} ${mid} ${x} ${bottom}`);
  });
}

interface Parts {
  /** Anything with a name: lights, glows, and whatever the instruments have that moves. */
  named: Map<string, HTMLElement>;
  strings: Map<string, Element[]>;
  keys: Map<number, SVGPathElement>;
}

/** The live room behind the glass. Every moving part follows the song's own timeline. */
export function Room({ timeline, clock, scale, cast }: RoomProps) {
  const root = useRef<HTMLDivElement>(null);
  const parts = useRef<Parts | null>(null);
  const lit = useRef(new Set<number>());
  const shown = useRef<{ mix: MixState; scale: string; storm: boolean } | null>(null);
  const storm = useCurios((s) => s.storm);
  const fuse = useCurios((s) => s.fuse);
  const stormy = useRef(storm);
  const motion = useRef({ now: 1, target: 1 });
  const still = useRef(false);

  // Instruments come and go, and each brings its own moving parts.
  useLayoutEffect(() => {
    const named = new Map<string, HTMLElement>();
    const strings = new Map<string, Element[]>();
    const keys = new Map<number, SVGPathElement>();
    root.current!.querySelectorAll<HTMLElement>("[data-part],[data-glow],[data-light]").forEach((n) => {
      const { part, glow, light } = n.dataset;
      named.set(part ?? (glow ? `glow-${glow}` : `light-${light}`), n);
      if (part?.endsWith("-strings")) strings.set(part, [...n.children]);
    });
    root.current!.querySelectorAll<SVGPathElement>("[data-key]").forEach((n) => keys.set(Number(n.dataset.key), n));
    parts.current = { named, strings, keys };
    lit.current = new Set();
  }, [cast]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      still.current = query.matches;
    };
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    stormy.current = storm;
  }, [storm]);

  // The fuse blew: the lamps go, and the room goes dark until they come back.
  useEffect(() => {
    const p = parts.current;
    if (!fuse || !p) return;
    const steps = still.current ? DIM : FLICKER;
    // A flicker jumps from one brightness to the next; without motion it fades.
    const easing = still.current ? "ease-in-out" : "steps(1, end)";
    for (const [name, out] of [["lamps", 0], ["dark", 0.85]] as const) {
      const layer = p.named.get(`light-${name}`);
      const lit = Number(layer?.style.opacity || 0);
      layer?.animate?.(
        steps.map((k) => ({ opacity: out + (lit - out) * k, easing })),
        still.current ? 1400 : 1800,
      );
    }
  }, [fuse]);

  useBandFrame(timeline, clock, ({ pose, mix, beat }) => {
    const p = parts.current;
    if (!p) return;
    // Set once per change; the layers ease over in CSS.
    if (mix !== shown.current?.mix || scale !== shown.current.scale || stormy.current !== shown.current.storm) {
      shown.current = { mix, scale, storm: stormy.current };
      const rain = stormy.current ? 1 : mix.rain;
      const light = roomLight(mix, scale);
      motion.current.target = light.motion;
      root.current!.toggleAttribute("data-dusk", light.dusk);
      const fade = (name: string, opacity: number) => void (p.named.get(`light-${name}`)!.style.opacity = opacity.toFixed(3));
      fade("lamps", light.lamps);
      fade("dark", (1 - light.lamps) * 0.72);
      fade("haze", light.haze * 0.5);
      fade("moon", light.dusk ? light.beam : 0);
      fade("sun", light.dusk ? 0 : light.beam);
      fade("rain", rain);
      p.named.get("light-rain")!.toggleAttribute("data-raining", rain > 0);
      for (const chair of CHAIRS) p.named.get(`glow-${chair}`)!.parentElement!.toggleAttribute("data-out", mix.out.includes(chair));
    }
    motion.current.now += (motion.current.target - motion.current.now) * EASE;
    const levels = meterLevels(pose, mix.volumes);
    for (const name of CHAIRS) p.named.get(`glow-${name}`)!.style.opacity = Math.min(1, levels[name] * 0.85).toFixed(3);

    const pressed = new Set(pose.keys.map(foldIntoPiano));
    for (const midi of lit.current) {
      if (pressed.has(midi)) continue;
      const key = p.keys.get(midi);
      key?.setAttribute("fill", key.dataset.rest!);
      key?.removeAttribute("transform");
    }
    for (const midi of pressed) {
      if (lit.current.has(midi)) continue;
      const key = p.keys.get(midi);
      key?.setAttribute("fill", KEY_LIT);
      if (!still.current) key?.setAttribute("transform", "translate(0 4)");
    }
    lit.current = pressed;

    const m = still.current ? 0 : motion.current.now;
    for (const chair of ["bass", "guitar", "piano"] as const) {
      const touch = TOUCH[chair];
      const amount = pose[chair] * m;
      const strings = p.strings.get(`${chair}-strings`);
      if (strings) pluck(strings, ART[cast[chair]].strings ?? [], amount * touch.bow * Math.sin(beat * touch.hum));
      const sway = `rotate(${(amount * touch.sway * Math.sin(beat * touch.swing)).toFixed(2)}deg)`;
      for (const part of ["body", "strings"]) p.named.get(`${chair}-${part}`)?.style.setProperty("transform", sway);
    }
    const jump = (part: string, transform: string) => p.named.get(part)?.style.setProperty("transform", transform);
    jump("kick", `scale(${(1 + pose.kick * m * 0.06).toFixed(4)})`);
    jump("snare", `translateY(${(pose.snare * m * -2.6).toFixed(2)}%) rotate(${(pose.snare * m * 2).toFixed(2)}deg)`);
    jump("hat", `translateY(${(pose.hat * m * 1.6).toFixed(2)}%) rotate(${(pose.hat * m * -9).toFixed(2)}deg)`);
  });

  return (
    <div ref={root} className={styles.room} aria-hidden="true" data-storm={storm || undefined}>
      <Backdrop dusk={roomLight(clock.currentMix(), scale).dusk} />
      <Lamplight />
      <WindowLight />
      <WindowCurios />
      <div className={styles.haze} data-light="haze" />
      {CHAIRS.map((chair) => {
        const { Art } = ART[cast[chair]];
        return (
          <div key={chair} className={styles[chair]} data-chair={chair}>
            <div className={styles.glow} data-glow={chair} />
            <div key={cast[chair]} className={styles.instrument}>
              <Art />
            </div>
          </div>
        );
      })}
      {storm && <IndoorRain />}
      <div className={styles.dark} data-light="dark" />
      <Lightning />
      <div className={styles.glassSheen} />
    </div>
  );
}
