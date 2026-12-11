import { Baked } from "./Baked";
import { Ink, INK, PAPER, rect } from "./ink";
import { Layer } from "./Layer";
import { evenStrings, Strings } from "./Strings";

const VIEW = "0 0 480 410";
const BODY =
  "M210 146C174 143 152 160 154 190C155 207 167 213 173 221C182 232 182 247 173 257C155 269 140 290 144 318C149 351 180 364 210 364C240 364 271 351 276 318C280 290 265 269 247 257C238 247 238 232 247 221C253 213 265 207 266 190C268 160 246 143 210 146Z";
export const VIOLIN_STRINGS = evenStrings([202.5, 207.5, 212.5, 217.5], 50, 296);

/** Violin on a stand, its bow leaning on the music stand beside it. */
export function Violin() {
  return (
    <>
      <Layer view={VIEW}>
        <Baked id="rough-violin-stand">
          {/* music stand */}
          <path d="M372 190V388M372 372L330 404M372 372L414 404" stroke={INK} strokeWidth={7} strokeLinecap="round" fill="none" />
          <Ink d="M302 100H442L450 190H294Z" fill="#6b4226" w={5} off={[3, 2]} />
          <g transform="rotate(-3 340 140)">
            <Ink d={rect(314, 92, 56, 80)} fill={PAPER} w={3} off={[2, 2]} />
            <path d="M322 108H362M322 120H362M322 132H362M322 144H362M322 156H350" stroke={INK} strokeWidth={2} opacity={0.6} />
          </g>
          <g transform="rotate(2 402 140)">
            <Ink d={rect(374, 94, 56, 78)} fill="#f7ecd2" w={3} off={[2, 2]} />
            <path d="M382 110H422M382 122H422M382 134H422M382 146H412" stroke={INK} strokeWidth={2} opacity={0.6} />
          </g>
          <Ink d={rect(288, 184, 168, 12, 3)} fill="#8a5a33" w={4} off={[2, 1]} />
          {/* the violin's own stand */}
          <path d="M210 330V386M210 372L164 404M210 372L256 404M178 344Q210 372 242 344" stroke={INK} strokeWidth={8} strokeLinecap="round" fill="none" />
          {/* bow */}
          <path d="M322 196L300 400" stroke={INK} strokeWidth={9} strokeLinecap="round" />
          <path d="M322 196L300 400" stroke="#a8622a" strokeWidth={4} strokeLinecap="round" />
          <path d="M331 200L311 388" stroke={PAPER} strokeWidth={3.5} />
          <Ink d="M301 366L316 368L313 390L298 388Z" fill="#4a2d1c" w={3} off={[0, 0]} />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="piano-body">
        <Baked id="rough-violin-body">
          {/* scroll and pegs */}
          <path d="M184 34H236M186 48H234" stroke={INK} strokeWidth={7} strokeLinecap="round" />
          <Ink d="M201 58L203 28C196 10 214 2 222 12C228 22 217 28 215 22L219 58Z" fill="#6b4226" w={4} off={[1, 1]} />
          <Ink d={BODY} fill="#e0962e" w={5} off={[4, 3]} />
          <path d={BODY} fill="none" stroke="#f7cf7c" strokeWidth={3} transform="translate(17 21) scale(.92)" />
          <path d="M181 242C171 249 187 270 177 284M239 242C249 249 233 270 243 284" fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />
          <Ink d="M201 54H219L224 246H196Z" fill="#2b1b14" w={4} off={[0, 0]} />
          <Ink d="M192 270H228L224 279H196Z" fill={PAPER} w={3} off={[0, 0]} />
          <Ink d="M199 294H221L216 350H204Z" fill="#2b1b14" w={3} off={[0, 0]} />
          <Ink d="M160 338C160 322 188 322 194 336C198 350 184 358 174 354Z" fill="#4a2d1c" w={3.5} off={[0, 0]} />
        </Baked>
      </Layer>
      <Strings view={VIEW} part="piano-strings" lines={VIOLIN_STRINGS} width={1.8} />
    </>
  );
}
