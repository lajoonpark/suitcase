import { Baked } from "./Baked";
import { ellipse, Ink, INK, PAPER, rect } from "./ink";
import { Layer } from "./Layer";
import { evenStrings, Strings } from "./Strings";

const VIEW = "0 0 220 470";
const BODY =
  "M124 250C138 246 146 222 164 222C184 224 184 250 174 272C166 290 172 304 182 322C200 356 190 410 156 430C128 446 88 446 62 430C30 408 24 362 42 332C54 312 54 298 44 276C34 250 40 226 60 228C80 230 84 250 97 254Z";
export const ELECTRIC_STRINGS = evenStrings([100.5, 104.5, 108.5, 112.5, 116.5, 120.5], 52, 398);

/** Solid-body electric on a stand, in front of a little amp. */
export function ElectricGuitar() {
  return (
    <>
      <Layer view={VIEW}>
        <Baked id="rough-electric">
          <Ink d={rect(128, 334, 92, 112, 8)} fill="#8a5a33" w={5} off={[3, 2]} />
          <Ink d={rect(138, 364, 72, 72, 4)} fill="#3a2a20" w={4} off={[0, 0]} />
          <path d="M148 368V432M160 368V432M172 368V432M184 368V432M196 368V432" stroke="#6d5238" strokeWidth={3} />
          <Ink d={ellipse(200, 349, 5)} fill="#f2694c" w={2.5} off={[0, 0]} />
          <path d="M66 462L92 330M154 462L128 330M44 444H176" stroke={INK} strokeWidth={8} strokeLinecap="round" />
          <path d="M170 402C206 420 206 456 168 460C120 466 20 452 -8 462" fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="guitar-body">
        <Baked id="rough-electric-body">
          {[14, 22, 30, 38, 46].map((y, i) => (
            <Ink key={y} d={ellipse(87 - i * 0.6, y + 3, 6, 4)} fill="#e0a23a" w={2.5} off={[0, 0]} />
          ))}
          <Ink d="M96 56L90 14C92 2 112 0 122 8C134 18 128 30 132 40L125 56Z" fill="#e9d3a6" w={4} off={[2, 2]} />
          <Ink d={BODY} fill="#2f9a8c" w={5} off={[4, 3]} />
          <path d="M78 284C64 320 60 368 78 404C100 424 124 408 134 388C150 372 154 342 142 318L132 290Z" fill={PAPER} />
          <path d="M78 284C64 320 60 368 78 404C100 424 124 408 134 388C150 372 154 342 142 318L132 290Z" fill="none" stroke={INK} strokeWidth={3} />
          <Ink d={rect(97, 52, 27, 226)} fill="#8a5a33" />
          {[76, 98, 118, 137, 155, 172, 188, 203, 217, 230, 242, 253].map((y) => (
            <path key={y} d={`M97 ${y}H124`} stroke="#f0dfc0" strokeWidth={2} />
          ))}
          {[107, 146, 180, 236].map((y) => (
            <path key={y} d={ellipse(110.5, y, 2.6)} fill={INK} />
          ))}
          <Ink d={rect(90, 306, 41, 13, 4)} fill={INK} w={3} off={[0, 0]} />
          <Ink d={rect(90, 354, 41, 13, 4)} fill={INK} w={3} off={[0, 0]} />
          <Ink d={rect(88, 392, 45, 14, 3)} fill="#d8c49a" w={3} off={[0, 0]} />
          <Ink d={ellipse(156, 378, 7)} fill="#e0a23a" w={3} off={[0, 0]} />
          <Ink d={ellipse(164, 398, 7)} fill="#e0a23a" w={3} off={[0, 0]} />
        </Baked>
      </Layer>
      <Strings view={VIEW} part="guitar-strings" lines={ELECTRIC_STRINGS} width={1.5} />
    </>
  );
}
