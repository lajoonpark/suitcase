import { Baked } from "./Baked";
import { ellipse, Ink, INK, PAPER, rect } from "./ink";
import { Layer } from "./Layer";
import { evenStrings, Strings } from "./Strings";

const VIEW = "0 0 330 500";
const BODY =
  "M214 172C196 180 190 204 164 220C138 238 138 274 154 292C166 305 166 322 152 335C124 354 114 396 128 430C142 462 180 470 214 470C248 470 286 462 300 430C314 396 304 354 276 335C262 322 262 305 274 292C290 274 290 238 264 220C238 204 232 180 214 172Z";
export const UPRIGHT_STRINGS = evenStrings([206, 211.4, 216.8, 222.2], 50, 396);

/** Double bass on its spike, with a stool to lean on. */
export function UprightBass() {
  return (
    <>
      <Layer view={VIEW}>
        <Baked id="rough-stool">
          <path d="M44 344L24 486M92 344L112 486M68 344V480M32 430H104" stroke={INK} strokeWidth={11} strokeLinecap="round" />
          <path d="M44 344L24 486M92 344L112 486M68 344V480M32 430H104" stroke="#8a5a33" strokeWidth={4.5} strokeLinecap="round" />
          <Ink d="M22 326V338C22 352 114 352 114 338V326Z" fill="#8a5a33" w={5} off={[2, 2]} />
          <Ink d={ellipse(68, 326, 46, 12)} fill="#b8472f" w={5} off={[2, 1]} />
          <path d="M214 466V492" stroke={INK} strokeWidth={8} strokeLinecap="round" />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="bass-body">
        <Baked id="rough-upright">
          <path d="M184 30H244M186 46H242" stroke={INK} strokeWidth={9} strokeLinecap="round" />
          <path d="M184 30H196M232 30H244M186 46H198M230 46H242" stroke="#e0a23a" strokeWidth={4} strokeLinecap="round" />
          <Ink d="M202 58L204 26C196 6 216 -4 226 8C232 20 220 26 217 18L225 58Z" fill="#4a2d1c" w={4} off={[1, 1]} />
          <Ink d={BODY} fill="#7d55b0" w={6} off={[4, 3]} />
          <path d={BODY} fill="none" stroke="#b58ae6" strokeWidth={3.5} transform="translate(15 23) scale(.93)" />
          <path d="M172 318C160 328 180 356 168 376M256 318C268 328 248 356 260 376" fill="none" stroke={INK} strokeWidth={6.5} strokeLinecap="round" />
          <Ink d="M203 52H225L231 326H197Z" fill="#2b1b14" w={4} off={[0, 0]} />
          <Ink d="M188 360H240L234 374H194Z" fill={PAPER} w={3.5} off={[0, 0]} />
          <Ink d="M200 392H228L222 452H206Z" fill="#2b1b14" w={3.5} off={[0, 0]} />
          <path d={rect(207, 400, 14, 4, 2)} fill="#e0a23a" />
        </Baked>
      </Layer>
      <Strings view={VIEW} part="bass-strings" lines={UPRIGHT_STRINGS} width={2.4} />
    </>
  );
}
