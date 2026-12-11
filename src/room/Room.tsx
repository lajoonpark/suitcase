"use client";

import { useEffect, useRef } from "react";
import type { Timeline } from "@/music/timeline";
import type { MixState } from "@/music/types";
import { Backdrop, Lamplight, WindowLight } from "./art/Backdrop";
import { Bass, BASS_STRINGS } from "./art/Bass";
import { Drums } from "./art/Drums";
import { Guitar, GUITAR_STRINGS } from "./art/Guitar";
import { foldIntoPiano, Piano } from "./art/Piano";
import { roomLight } from "./light";
import { meterLevels } from "./pose";
import styles from "./room.module.css";
import { useBandFrame, type BandClock } from "./useBandFrame";

interface RoomProps {
  timeline: Timeline;
  clock: BandClock;
  /** The song's scale; sets the light in the back window. */
  scale: string;
}

const INSTRUMENTS = ["bass", "guitar", "piano", "drums"] as const;
const KEY_LIT = "#f2b33d";
/** How much of the gap to a new amount of movement closes per frame: about half a second in all. */
const EASE = 0.1;

/** Strings bow back and forth between nut and bridge, neighbours in opposite directions. */
function pluck(paths: Element[], strings: { xs: number[]; top: number; bottom: number }, amount: number) {
  const mid = strings.top + (strings.bottom - strings.top) * 0.62;
  paths.forEach((p, i) => {
    const x = strings.xs[i];
    p.setAttribute("d", `M${x} ${strings.top}Q${(x + (i % 2 ? -amount : amount)).toFixed(2)} ${mid} ${x} ${strings.bottom}`);
  });
}

/** The live room behind the glass. Every moving part follows the song's own timeline. */
export function Room({ timeline, clock, scale }: RoomProps) {
  const root = useRef<HTMLDivElement>(null);
  const parts = useRef<{ el: Record<string, HTMLElement>; strings: Record<"guitar" | "bass", Element[]>; keys: Map<number, SVGPathElement> } | null>(null);
  const lit = useRef(new Set<number>());
  const shown = useRef<{ mix: MixState; scale: string } | null>(null);
  const motion = useRef({ now: 1, target: 1 });
  const still = useRef(false);

  useEffect(() => {
    const el = root.current!;
    const byPart: Record<string, HTMLElement> = {};
    el.querySelectorAll<HTMLElement>("[data-part],[data-glow],[data-light]").forEach((n) => {
      byPart[n.dataset.part ?? (n.dataset.glow ? `glow-${n.dataset.glow}` : `light-${n.dataset.light}`)] = n;
    });
    const keys = new Map<number, SVGPathElement>();
    el.querySelectorAll<SVGPathElement>("[data-key]").forEach((n) => keys.set(Number(n.dataset.key), n));
    parts.current = {
      el: byPart,
      strings: {
        guitar: [...byPart["guitar-strings"].children],
        bass: [...byPart["bass-strings"].children],
      },
      keys,
    };
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      still.current = query.matches;
    };
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  useBandFrame(timeline, clock, ({ pose, mix, beat }) => {
    const p = parts.current;
    if (!p) return;
    // Set once per change; the layers ease over in CSS.
    if (mix !== shown.current?.mix || scale !== shown.current.scale) {
      shown.current = { mix, scale };
      const light = roomLight(mix, scale);
      motion.current.target = light.motion;
      root.current!.toggleAttribute("data-dusk", light.dusk);
      p.el["light-lamps"].style.opacity = light.lamps.toFixed(3);
      p.el["light-dark"].style.opacity = ((1 - light.lamps) * 0.72).toFixed(3);
      p.el["light-haze"].style.opacity = (light.haze * 0.5).toFixed(3);
      p.el["light-moon"].style.opacity = (light.dusk ? light.beam : 0).toFixed(3);
      p.el["light-sun"].style.opacity = (light.dusk ? 0 : light.beam).toFixed(3);
    }
    motion.current.now += (motion.current.target - motion.current.now) * EASE;
    const levels = meterLevels(pose);
    for (const name of INSTRUMENTS) p.el[`glow-${name}`].style.opacity = Math.min(1, levels[name] * 0.85).toFixed(3);

    const pressed = new Set(pose.keys.map(foldIntoPiano));
    for (const midi of lit.current) {
      if (pressed.has(midi)) continue;
      const key = p.keys.get(midi)!;
      key.setAttribute("fill", key.dataset.rest!);
      key.removeAttribute("transform");
    }
    for (const midi of pressed) {
      if (lit.current.has(midi)) continue;
      const key = p.keys.get(midi)!;
      key.setAttribute("fill", KEY_LIT);
      if (!still.current) key.setAttribute("transform", "translate(0 4)");
    }
    lit.current = pressed;

    const m = still.current ? 0 : motion.current.now;
    const shake = Math.sin(beat * 46);
    pluck(p.strings.guitar, GUITAR_STRINGS, pose.guitar * m * 7 * shake);
    pluck(p.strings.bass, BASS_STRINGS, pose.bass * m * 9 * Math.sin(beat * 34));
    const sway = (amount: number, wave: number) => `rotate(${(amount * m * wave).toFixed(2)}deg)`;
    const guitarSway = sway(pose.guitar, Math.sin(beat * 6) * 1.6);
    const bassSway = sway(pose.bass, Math.sin(beat * 5) * 1.4);
    p.el["guitar-body"].style.transform = p.el["guitar-strings"].style.transform = guitarSway;
    p.el["bass-body"].style.transform = p.el["bass-strings"].style.transform = bassSway;
    p.el.kick.style.transform = `scale(${(1 + pose.kick * m * 0.06).toFixed(4)})`;
    p.el.snare.style.transform = `translateY(${(pose.snare * m * -2.6).toFixed(2)}%) rotate(${(pose.snare * m * 2).toFixed(2)}deg)`;
    p.el.hat.style.transform = `translateY(${(pose.hat * m * 1.6).toFixed(2)}%) rotate(${(pose.hat * m * -9).toFixed(2)}deg)`;
  });

  return (
    <div ref={root} className={styles.room} aria-hidden="true">
      <Backdrop dusk={roomLight(clock.currentMix(), scale).dusk} />
      <Lamplight />
      <WindowLight />
      <div className={styles.haze} data-light="haze" />
      <div className={styles.bass}>
        <div className={styles.glow} data-glow="bass" />
        <Bass />
      </div>
      <div className={styles.guitar}>
        <div className={styles.glow} data-glow="guitar" />
        <Guitar />
      </div>
      <div className={styles.piano}>
        <div className={styles.glow} data-glow="piano" />
        <Piano />
      </div>
      <div className={styles.drums}>
        <div className={styles.glow} data-glow="drums" />
        <Drums />
      </div>
      <div className={styles.dark} data-light="dark" />
      <div className={styles.glassSheen} />
    </div>
  );
}
