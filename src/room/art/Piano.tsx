import { isBlack } from "@/view/geometry";
import { Baked } from "./Baked";
import { Ink, INK, PAPER, rect } from "./ink";
import { Layer } from "./Layer";

const VIEW = "0 0 480 410";
/** The upright shows C4..C6, the melody's range; other pitches fold into it. */
export const PIANO_LOW = 60;
export const PIANO_HIGH = 84;
const WHITE_W = 26;
const KEYS_X = 45;

function keyShapes() {
  let white = 0;
  return Array.from({ length: PIANO_HIGH - PIANO_LOW + 1 }, (_, i) => {
    const midi = PIANO_LOW + i;
    if (isBlack(midi)) return { midi, black: true, x: KEYS_X + white * WHITE_W - 8, w: 16 };
    return { midi, black: false, x: KEYS_X + white++ * WHITE_W, w: WHITE_W };
  });
}

const KEYS = keyShapes();

export function foldIntoPiano(midi: number): number {
  let m = midi;
  while (m < PIANO_LOW) m += 12;
  while (m > PIANO_HIGH) m -= 12;
  return m;
}

function Key({ midi, black, x, w }: (typeof KEYS)[number]) {
  return (
    <path
      data-key={midi}
      d={black ? rect(x, 214, w, 17, 2) : rect(x, 214, w, 30, 2)}
      fill={black ? INK : PAPER}
      data-rest={black ? INK : PAPER}
      stroke={INK}
      strokeWidth={2.5}
    />
  );
}

/** The studio cat. It sleeps on the piano, or wherever there is room when the piano is out. */
export function SleepingCat({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <Ink d="M318 54C308 30 330 14 362 16C398 16 412 36 406 54Z" fill="#4a3a34" w={4} />
      <Ink d="M322 54C306 54 298 42 304 30L303 16L314 24Q320 21 327 24L337 16L337 32C342 44 336 54 322 54Z" fill="#4a3a34" w={4} off={[0, 0]} />
      <path d="M310 37Q313 40 316 37M324 37Q327 40 330 37" fill="none" stroke={PAPER} strokeWidth={2.5} strokeLinecap="round" />
      <path d="M404 50C424 54 428 70 418 84" fill="none" stroke={INK} strokeWidth={10} strokeLinecap="round" />
    </g>
  );
}

/** Honey-coloured upright, with a cat asleep on top. */
export function Piano() {
  return (
    <>
      <Layer view={VIEW}>
        <Baked id="rough-piano">
          <Ink d={rect(30, 70, 420, 152, 6)} fill="#c98a34" w={5} off={[4, 3]} />
          <Ink d={rect(18, 54, 444, 20, 5)} fill="#e0a23a" w={5} off={[3, 2]} />
          <path d={rect(54, 92, 108, 78, 6)} fill="none" stroke="#8a5a1e" strokeWidth={4} />
          <path d={rect(318, 92, 108, 78, 6)} fill="none" stroke="#8a5a1e" strokeWidth={4} />
          <g transform="rotate(-2 240 140)">
            <Ink d={rect(184, 98, 58, 76)} fill={PAPER} w={3} off={[2, 2]} />
            <path d="M193 114H233M193 126H233M193 138H233M193 150H225" stroke={INK} strokeWidth={2} opacity={0.6} />
          </g>
          <g transform="rotate(3 270 140)">
            <Ink d={rect(244, 98, 58, 76)} fill="#f7ecd2" w={3} off={[2, 2]} />
            <path d="M253 114H293M253 126H293M253 138H293M253 150H280" stroke={INK} strokeWidth={2} opacity={0.6} />
          </g>
          <Ink d={rect(170, 174, 142, 8, 2)} fill="#8a5a1e" w={3} off={[0, 0]} />
          {/* body under the keys */}
          <Ink d={rect(48, 250, 384, 138)} fill="#b87a2c" w={5} off={[4, 3]} />
          <path d={rect(76, 268, 328, 92, 6)} fill="none" stroke="#8a5a1e" strokeWidth={4} />
          <path d="M222 374V392M240 374V394M258 374V392" stroke="#f2c46a" strokeWidth={7} strokeLinecap="round" />
          <Ink d={rect(22, 244, 24, 154, 4)} fill="#e0a23a" w={4} />
          <Ink d={rect(434, 244, 24, 154, 4)} fill="#e0a23a" w={4} />
          <Ink d={rect(16, 206, 448, 44, 5)} fill="#8a5a1e" w={5} off={[0, 0]} />
          <SleepingCat x={0} y={0} />
          {/* a mug */}
          <Ink d={rect(78, 30, 26, 24, 4)} fill="#4f8d84" w={4} off={[2, 1]} />
          <path d="M104 36Q116 38 104 48" fill="none" stroke={INK} strokeWidth={4} />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="piano-keys">
        {KEYS.filter((k) => !k.black).map((k) => (
          <Key key={k.midi} {...k} />
        ))}
        {KEYS.filter((k) => k.black).map((k) => (
          <Key key={k.midi} {...k} />
        ))}
      </Layer>
    </>
  );
}
