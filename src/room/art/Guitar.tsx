import { Baked } from "./Baked";
import { ellipse, Ink, INK, PAPER, rect } from "./ink";
import { Layer } from "./Layer";

const VIEW = "0 0 220 470";
const BODY =
  "M110 222C68 218 50 244 54 278C57 302 68 310 60 330C40 348 28 370 32 396C36 432 72 446 110 446C148 446 184 432 188 396C192 370 180 348 160 330C152 310 163 302 166 278C170 244 152 218 110 222Z";
/** Where each string sits across the neck, and its top and bottom. */
export const GUITAR_STRINGS = { xs: [100.5, 104.5, 108.5, 112.5, 116.5, 120.5], top: 52, bottom: 384 };

/** Steel-string acoustic on a stand, painted teal like its notes. */
export function Guitar() {
  return (
    <>
      <Layer view={VIEW}>
        <Baked id="rough-guitar">
          <path d="M66 462L92 330M154 462L128 330" stroke={INK} strokeWidth={8} strokeLinecap="round" />
          <path d="M44 440H176" stroke={INK} strokeWidth={8} strokeLinecap="round" />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="guitar-body">
        <Baked id="rough-guitar-body">
          <Ink d="M96 8H125L128 54H93Z" fill="#6b4226" />
          {[18, 31, 44].map((y) => (
            <g key={y}>
              <Ink d={rect(82, y - 4, 10, 8, 2)} fill="#e0a23a" w={2.5} off={[0, 0]} />
              <Ink d={rect(129, y - 4, 10, 8, 2)} fill="#e0a23a" w={2.5} off={[0, 0]} />
            </g>
          ))}
          <Ink d={BODY} fill="#2f9a8c" w={5} off={[4, 3]} />
          <path d={BODY} fill="none" stroke="#8fd8c8" strokeWidth={3} transform="translate(11 33) scale(.9)" />
          <Ink d={rect(97, 52, 27, 186)} fill="#4a2d1c" />
          {[76, 98, 118, 137, 155, 172, 188, 203].map((y) => (
            <path key={y} d={`M97 ${y}H124`} stroke="#c9a65a" strokeWidth={2} />
          ))}
          <path d="M128 292C150 300 160 322 150 348C138 344 130 330 128 316Z" fill="#8a3a2c" />
          <Ink d={ellipse(110, 296, 23)} fill={INK} w={4} off={[0, 0]} />
          <path d={ellipse(110, 296, 29)} fill="none" stroke={PAPER} strokeWidth={3} strokeDasharray="5 4" />
          <Ink d={rect(82, 380, 56, 13, 4)} fill="#4a2d1c" />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="guitar-strings">
        {GUITAR_STRINGS.xs.map((x) => (
          <path key={x} d={`M${x} ${GUITAR_STRINGS.top}L${x} ${GUITAR_STRINGS.bottom}`} fill="none" stroke="#f7e8c4" strokeWidth={1.6} />
        ))}
      </Layer>
    </>
  );
}
