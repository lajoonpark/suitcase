"use client";

import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { useKnobStore } from "@/levers/knobStore";

/** Dragging this many pixels sweeps a knob through its full range. */
const DRAG_RANGE_PX = 180;
const SWEEP_DEG = 270;

function useControl(label: string, fallback: number) {
  const value = useKnobStore((s) => s.knobs.find((k) => k.label === label)?.value ?? fallback);
  const setValue = useKnobStore((s) => s.setValue);
  const grab = useKnobStore((s) => s.grab);
  const release = useKnobStore((s) => s.release);
  return { value, set: (v: number) => setValue(label, v), grab: () => grab(label), release: () => release(label) };
}

function arcPath(r: number, fromDeg: number, toDeg: number): string {
  const pt = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${32 + r * Math.cos(rad)} ${32 + r * Math.sin(rad)}`;
  };
  const large = toDeg - fromDeg > 180 ? 1 : 0;
  return `M ${pt(fromDeg)} A ${r} ${r} 0 ${large} 1 ${pt(toDeg)}`;
}

export function KnobControl({ label, initial }: { label: string; initial?: number }) {
  const { value, set, grab, release } = useControl(label, initial ?? 50);
  const drag = useRef<{ y: number; value: number } | null>(null);
  const start = -SWEEP_DEG / 2;
  const angle = start + (value / 100) * SWEEP_DEG;

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, value };
    grab();
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    set(drag.current.value + ((drag.current.y - e.clientY) / DRAG_RANGE_PX) * 100);
  };
  const onPointerUp = () => {
    if (!drag.current) return;
    drag.current = null;
    release();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, PageUp: 20, PageDown: -20 };
    if (e.key in steps) set(value + steps[e.key]);
    else if (e.key === "Home") set(0);
    else if (e.key === "End") set(100);
    else return;
    e.preventDefault();
    if (!e.repeat) grab();
  };
  const onKeyUp = (e: KeyboardEvent<HTMLDivElement>) => {
    if (["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft", "PageUp", "PageDown", "Home", "End"].includes(e.key)) release();
  };

  return (
    <div className="control">
      <div
        className="knob"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
      >
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <path className="knob-track" d={arcPath(26, start, start + SWEEP_DEG)} />
          {value > 0.5 && <path className="knob-value" d={arcPath(26, start, angle)} />}
          <circle className="knob-face" cx="32" cy="32" r="19" />
          <line
            className="knob-pointer"
            x1="32"
            y1="32"
            x2={32 + 14 * Math.cos(((angle - 90) * Math.PI) / 180)}
            y2={32 + 14 * Math.sin(((angle - 90) * Math.PI) / 180)}
          />
        </svg>
      </div>
      <span className="control-label">{label}</span>
      <span className="control-value">{Math.round(value)}</span>
    </div>
  );
}

export function ToggleControl({ label, initial }: { label: string; initial?: boolean }) {
  const { value, set, release } = useControl(label, initial ? 1 : 0);
  const on = value === 1;
  return (
    <div className="control">
      <button
        type="button"
        className="toggle"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => {
          set(on ? 0 : 1);
          release();
        }}
      >
        <span className="toggle-thumb" />
      </button>
      <span className="control-label">{label}</span>
      <span className="control-value">{on ? "on" : "off"}</span>
    </div>
  );
}
