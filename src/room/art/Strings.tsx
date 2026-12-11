import type { StringLine } from ".";
import { Layer } from "./Layer";

/** Strings side by side, all of one length. */
export const evenStrings = (xs: readonly number[], top: number, bottom: number): StringLine[] => xs.map((x) => ({ x, top, bottom }));

/** The sheet with an instrument's strings, which the room bows when it plays. */
export function Strings({ view, part, lines, width }: { view: string; part: string; lines: readonly StringLine[]; width: number }) {
  return (
    <Layer view={view} part={part}>
      {lines.map(({ x, top, bottom }) => (
        <path key={x} d={`M${x} ${top}L${x} ${bottom}`} fill="none" stroke="#f7e8c4" strokeWidth={width} />
      ))}
    </Layer>
  );
}
