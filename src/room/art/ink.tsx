import type { ReactNode } from "react";

export const INK = "#1f1410";
export const PAPER = "#f0dfc0";

interface InkProps {
  d: string;
  fill?: string;
  /** Outline width. 0 prints the fill alone. */
  w?: number;
  /** How far the colour is printed off its outline, like a badly lined-up poster. */
  off?: [number, number];
}

/** One printed shape: flat colour, slightly off its ink outline. */
export function Ink({ d, fill, w = 4, off = [3, 2] }: InkProps) {
  return (
    <>
      {fill && <path d={d} fill={fill} transform={`translate(${off[0]} ${off[1]})`} />}
      {w > 0 && <path d={d} fill="none" stroke={INK} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" />}
    </>
  );
}

export const rect = (x: number, y: number, width: number, height: number, r = 0) =>
  r
    ? `M${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${y + height - r}Q${x + width} ${y + height} ${x + width - r} ${y + height}H${x + r}Q${x} ${y + height} ${x} ${y + height - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`
    : `M${x} ${y}H${x + width}V${y + height}H${x}Z`;

export const ellipse = (cx: number, cy: number, rx: number, ry = rx) =>
  `M${cx - rx} ${cy}A${rx} ${ry} 0 1 1 ${cx + rx} ${cy}A${rx} ${ry} 0 1 1 ${cx - rx} ${cy}Z`;

/**
 * Wobbles everything inside it so lines look hand-cut. Only for art that never
 * changes, and for the instruments use Baked, which keeps the result.
 */
export function Rough({ id, scale = 9, children }: { id: string; scale?: number; children: ReactNode }) {
  return (
    <>
      <filter id={id} x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="1" seed="7" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale={scale} xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <g filter={`url(#${id})`}>{children}</g>
    </>
  );
}
