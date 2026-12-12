"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { useKnobStore } from "@/levers/knobStore";
import { faderPosition, trimFor } from "@/levers/levers";
import { useTrimStore } from "@/levers/trimStore";
import { LEVERS, type Lever } from "@/music/types";
import { useCurios } from "@/room/curios";
import styles from "./desk.module.css";

/** Short enough for a strip of tape; screen readers get the full name. */
const TAPE: Record<Lever, string> = {
  tempo: "tempo",
  loudness: "loud",
  brightness: "bright",
  space: "space",
  swing: "swing",
  density: "busy",
};

const CAP_PX = 34;
/** Near enough the top to count as all the way up, and far enough down to count as backed off again. */
const FLOORED = 0.97;
const BACKED_OFF = 0.9;
const STEPS: Record<string, number> = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05, PageUp: 0.2, PageDown: -0.2 };

/** What the feeling knobs are really doing: six faders that move with them, and that you can move yourself. */
export function Faders({ parked }: { parked: Partial<Record<Lever, string>> }) {
  useFuse(parked);
  return (
    <ul className={styles.faders} aria-label="Sound settings">
      {LEVERS.map((lever) => (
        <Fader key={lever} lever={lever} parked={parked[lever]} />
      ))}
    </ul>
  );
}

/** Every fader that can move pushed all the way up: the fuse blows. Once, until one comes back down. */
function useFuse(parked: Partial<Record<Lever, string>>) {
  const knobs = useKnobStore((s) => s.knobs);
  const trims = useTrimStore((s) => s.trims);
  const blown = useRef(false);
  const free = LEVERS.filter((lever) => !parked[lever]);
  const lowest = Math.min(...free.map((lever) => faderPosition(lever, knobs, trims)));
  useEffect(() => {
    if (free.length < 3) return;
    if (lowest >= FLOORED && !blown.current) {
      blown.current = true;
      useCurios.getState().blowFuse();
    } else if (lowest < BACKED_OFF) blown.current = false;
  }, [lowest, free.length]);
}

/** `parked`: why this fader has nothing to change right now. */
function Fader({ lever, parked }: { lever: Lever; parked?: string }) {
  const position = faderPosition(
    lever,
    useKnobStore((s) => s.knobs),
    useTrimStore((s) => s.trims),
  );
  const reasonId = useId();
  /** How far the pointer is from the middle of the cap it holds. */
  const grip = useRef(0);
  const [dragging, setDragging] = useState(false);

  const moveTo = (p: number) => useTrimStore.getState().setTrim(lever, trimFor(lever, p, useKnobStore.getState().knobs));
  const reset = () => useTrimStore.getState().resetTrim(lever);

  const letGo = () => setDragging(false);
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const { bottom, height } = e.currentTarget.getBoundingClientRect();
    if (height > CAP_PX) moveTo((bottom - CAP_PX / 2 - (e.clientY - grip.current)) / (height - CAP_PX));
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (parked || e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { bottom, height } = e.currentTarget.getBoundingClientRect();
    const offset = e.clientY - (bottom - CAP_PX / 2 - position * (height - CAP_PX));
    const onCap = Math.abs(offset) <= CAP_PX / 2;
    grip.current = onCap ? offset : 0;
    setDragging(true);
    if (!onCap) drag(e);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    // The release can happen where this fader never hears of it. Don't follow a cursor that holds nothing.
    if (!(e.buttons & 1)) letGo();
    else if (!parked) drag(e);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (parked) return;
    if (e.key in STEPS) moveTo(position + STEPS[e.key]);
    else if (e.key === "Home") moveTo(0);
    else if (e.key === "End") moveTo(1);
    else if (e.key === "Delete" || e.key === "Backspace") reset();
    else return;
    e.preventDefault();
  };

  return (
    <li className={styles.fader} data-parked={parked ? true : undefined}>
      <div
        className={styles.track}
        role="slider"
        tabIndex={0}
        aria-label={lever}
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position * 100)}
        aria-disabled={parked ? true : undefined}
        aria-describedby={parked ? reasonId : undefined}
        data-dragging={(dragging && !parked) || undefined}
        style={{ "--cap": `${CAP_PX}px`, "--p": position } as CSSProperties}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onLostPointerCapture={letGo}
        onDragStart={(e) => e.preventDefault()}
        onDoubleClick={() => !parked && reset()}
        onKeyDown={onKeyDown}
      >
        <span className={styles.cap} />
      </div>
      <span className={styles.faderLabel} aria-hidden="true">
        {TAPE[lever]}
      </span>
      {parked && (
        <span id={reasonId} className={styles.reason}>
          {parked}
        </span>
      )}
    </li>
  );
}
