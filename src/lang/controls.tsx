"use client";

import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { useKnobStore } from "@/levers/knobStore";

/** Dragging this many pixels sweeps a knob through its full range. */
const DRAG_RANGE_PX = 180;
const SWEEP_DEG = 270;

function useControl(label: string, fallback: number) {
  const value = useKnobStore((s) => s.knobs.find((k) => k.label === label)?.value ?? fallback);
  const added = useKnobStore((s) => s.knobs.find((k) => k.label === label)?.added ?? false);
  const setValue = useKnobStore((s) => s.setValue);
  const grab = useKnobStore((s) => s.grab);
  const release = useKnobStore((s) => s.release);
  return { value, added, set: (v: number) => setValue(label, v), grab: () => grab(label), release: () => release(label) };
}

const TICKS = Array.from({ length: 11 }, (_, i) => i * 10);

/** A bakelite cap with twelve shallow flutes, drawn around (32, 32). */
const CAP = (() => {
  const points = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 2 ? 18.2 : 20.4;
    return `${(32 + r * Math.cos(a)).toFixed(2)} ${(32 + r * Math.sin(a)).toFixed(2)}`;
  });
  return `M${points.join("L")}Z`;
})();

export function KnobControl({ label, initial }: { label: string; initial?: number }) {
  const { value, added, set, grab, release } = useControl(label, initial ?? 50);
  const drag = useRef<{ y: number; value: number } | null>(null);
  const start = -SWEEP_DEG / 2;
  const angle = start + (value / 100) * SWEEP_DEG;

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, value };
    grab();
  };
  const letGo = () => {
    if (!drag.current) return;
    drag.current = null;
    release();
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    // The release can happen where this knob never hears of it. Don't follow a cursor that holds nothing.
    if (!(e.buttons & 1)) letGo();
    if (!drag.current) return;
    set(drag.current.value + ((drag.current.y - e.clientY) / DRAG_RANGE_PX) * 100);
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
    <div className="control" data-new={added || undefined}>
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
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onLostPointerCapture={letGo}
        onDragStart={(e) => e.preventDefault()}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
      >
        <svg viewBox="0 0 64 64" aria-hidden="true">
          {TICKS.map((t) => (
            <path key={t} className="knob-tick" data-on={t <= value + 0.5 || undefined} d="M32 1.5V5.5" transform={`rotate(${start + (t / 100) * SWEEP_DEG} 32 32)`} />
          ))}
          <circle className="knob-skirt" cx="32" cy="32" r="23.5" />
          <g transform={`rotate(${angle} 32 32)`}>
            <path className="knob-cap" d={CAP} />
            <circle className="knob-face" cx="32" cy="32" r="12.5" />
            <path className="knob-pointer" d="M32 14V25" />
          </g>
        </svg>
      </div>
      <span className="control-label">{label}</span>
      <span className="control-value">{Math.round(value)}</span>
    </div>
  );
}

export function ToggleControl({ label, initial }: { label: string; initial?: boolean }) {
  const { value, added, set, release } = useControl(label, initial ? 1 : 0);
  const on = value === 1;
  return (
    <div className="control" data-new={added || undefined}>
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
        <svg viewBox="0 0 62 98" aria-hidden="true">
          <rect className="toggle-plate" x="9" y="16" width="44" height="76" rx="7" />
          <circle className="toggle-lamp" cx="31" cy="8" r="6" />
          <rect className="toggle-slot" x="22" y="34" width="18" height="40" rx="9" />
          <g className="toggle-lever">
            <path d="M26 56L23 30Q22 22 31 22Q40 22 39 30L36 56Q31 60 26 56Z" />
          </g>
        </svg>
      </button>
      <span className="control-label">{label}</span>
      <span className="control-value">{on ? "on" : "off"}</span>
    </div>
  );
}
