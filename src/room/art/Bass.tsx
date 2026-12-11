import { Baked } from "./Baked";
import { ellipse, Ink, INK, PAPER, rect } from "./ink";
import { Layer } from "./Layer";

const VIEW = "0 0 330 500";
const BODY =
  "M204 296C190 292 184 266 168 258C152 252 144 272 150 296C154 314 162 322 158 340C146 360 138 390 148 420C160 456 198 468 228 462C270 456 296 428 290 390C286 366 272 352 272 334C274 314 290 298 286 282C280 268 262 280 248 294L236 300H204Z";
export const BASS_STRINGS = { xs: [213.5, 218.5, 223.5, 228.5], top: 50, bottom: 418 };

/** Electric bass leaning by its amp, painted plum like its notes. */
export function Bass() {
  return (
    <>
      <Layer view={VIEW}>
        <Baked id="rough-amp">
          <Ink d={rect(14, 306, 150, 168, 10)} fill="#8a5a33" w={5} off={[4, 3]} />
          <Ink d={rect(26, 346, 126, 116, 4)} fill="#3a2a20" w={4} off={[0, 0]} />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M${32 + i * 14} 350V458`} stroke="#6d5238" strokeWidth={3} />
          ))}
          <path d={ellipse(89, 404, 44)} fill="none" stroke="#a88452" strokeWidth={4} />
          {[44, 70, 96].map((x) => (
            <Ink key={x} d={ellipse(x, 327, 8)} fill={PAPER} w={3} off={[0, 0]} />
          ))}
          <Ink d={ellipse(138, 327, 6)} fill="#f2694c" w={3} off={[0, 0]} />
          <path d="M62 306V292H116V306" fill="none" stroke={INK} strokeWidth={6} />
          <path d="M190 490L212 400M254 490L238 400" stroke={INK} strokeWidth={8} strokeLinecap="round" />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="bass-body">
        <Baked id="rough-bass-body">
          <Ink d="M206 50C204 34 204 20 212 10C224 2 240 8 242 22L236 50Z" fill="#4a2d1c" />
          {[18, 28, 38, 47].map((y, i) => (
            <Ink key={y} d={ellipse(199 - i, y, 6.5, 5)} fill="#e0a23a" w={2.5} off={[0, 0]} />
          ))}
          <Ink d={BODY} fill="#7d55b0" w={5} off={[4, 3]} />
          <path d="M222 300C250 306 266 326 258 360C256 392 246 410 222 408C204 404 196 372 198 344C200 322 208 306 222 300Z" fill={PAPER} />
          <Ink d={rect(208, 50, 26, 262)} fill="#6b4226" />
          {[76, 102, 126, 149, 171, 192, 212, 231, 249, 266, 282].map((y) => (
            <path key={y} d={`M208 ${y}H234`} stroke="#d8c49a" strokeWidth={2} />
          ))}
          <Ink d={rect(204, 346, 34, 14, 3)} fill={INK} w={3} off={[0, 0]} />
          <Ink d={rect(204, 372, 34, 14, 3)} fill={INK} w={3} off={[0, 0]} />
          <Ink d={rect(202, 412, 38, 14, 3)} fill="#d8c49a" w={3} off={[0, 0]} />
          <Ink d={ellipse(262, 416, 8)} fill="#e0a23a" w={3} off={[0, 0]} />
          <Ink d={ellipse(254, 438, 8)} fill="#e0a23a" w={3} off={[0, 0]} />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="bass-strings">
        {BASS_STRINGS.xs.map((x) => (
          <path key={x} d={`M${x} ${BASS_STRINGS.top}L${x} ${BASS_STRINGS.bottom}`} fill="none" stroke="#f7e8c4" strokeWidth={2.2} />
        ))}
      </Layer>
    </>
  );
}
