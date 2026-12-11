import type { StringLine } from ".";
import { Baked } from "./Baked";
import { ellipse, Ink, INK, rect } from "./ink";
import { Layer } from "./Layer";
import { Strings } from "./Strings";

const VIEW = "0 0 220 470";
/** The soundboard runs from here at the foot, up to the neck. */
const FOOT = { x: 54, y: 418 };
const RISE = 2.36;
const TOPS = [70, 64, 70, 79, 88, 95, 99, 101, 102, 102, 103, 106];
export const HARP_STRINGS: StringLine[] = TOPS.map((top, i) => {
  const x = 62 + i * 10.6;
  return { x, top, bottom: FOOT.y - (x - FOOT.x) * RISE };
});

/** A tall harp: teal wood, gilded at the crown and the foot. */
export function Harp() {
  return (
    <>
      <Layer view={VIEW} part="guitar-body">
        <Baked id="rough-harp">
          {/* foot */}
          <Ink d="M26 432H132C142 440 148 452 150 462H10C12 450 16 440 26 432Z" fill="#e0a23a" w={5} />
          <path d="M28 447H134" stroke="#8a5a1e" strokeWidth={3.5} strokeLinecap="round" />
          {/* soundbox */}
          <Ink d="M184 104L214 116L122 436H46Z" fill="#2f9a8c" w={5} off={[4, 3]} />
          <path d="M194 128L104 420" stroke="#8fd8c8" strokeWidth={3} strokeLinecap="round" />
          {[
            [172, 218],
            [152, 284],
            [131, 350],
          ].map(([x, y]) => (
            <Ink key={y} d={ellipse(x, y, 7, 13)} fill={INK} w={2} off={[0, 0]} />
          ))}
          <path d="M184 104L50 424" stroke="#f2c46a" strokeWidth={6} strokeLinecap="round" />
          {/* column */}
          <Ink d={rect(26, 66, 20, 368, 4)} fill="#2f9a8c" w={5} off={[3, 2]} />
          <path d="M33 96V408" stroke="#8fd8c8" strokeWidth={3} strokeLinecap="round" />
          <Ink d={rect(21, 406, 30, 16, 4)} fill="#e0a23a" w={4} off={[1, 1]} />
          <Ink d={rect(21, 78, 30, 14, 4)} fill="#e0a23a" w={4} off={[1, 1]} />
          {/* neck, curling over at the crown */}
          <Ink
            d="M22 70C14 34 34 12 60 22C86 32 92 64 124 70C150 75 166 60 190 66C212 72 220 96 212 118L184 112C168 94 138 108 112 96C86 84 74 56 56 60C50 62 48 66 48 72Z"
            fill="#e0a23a"
            w={5}
            off={[3, 2]}
          />
          <path d="M38 44C46 34 58 38 56 48C54 54 46 52 48 46" fill="none" stroke="#8a5a1e" strokeWidth={3.5} strokeLinecap="round" />
          {HARP_STRINGS.slice(2).map(({ x, top }) => (
            <path key={x} d={ellipse(x, top - 7, 2.4)} fill={INK} />
          ))}
        </Baked>
      </Layer>
      <Strings view={VIEW} part="guitar-strings" lines={HARP_STRINGS} width={1.8} />
    </>
  );
}
