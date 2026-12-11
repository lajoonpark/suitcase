import { Baked } from "./Baked";
import { ellipse, Ink, INK, PAPER, rect } from "./ink";
import { Layer } from "./Layer";
import { StudioCat } from "./Cat";
import { PIANO_HIGH, PIANO_LOW } from "./Piano";

const VIEW = "0 0 480 410";
const TEETH = Array.from({ length: PIANO_HIGH - PIANO_LOW + 1 }, (_, i) => ({ midi: PIANO_LOW + i, x: 109 + i * 10.6, length: 38 - i * 0.7 }));

/** An open music box on a side table: a brass cylinder over a steel comb with one tooth per note. */
export function MusicBox() {
  return (
    <>
      <Layer view={VIEW}>
        <Baked id="rough-music-box">
          {/* the table, with the cat underneath (see StudioCat below) */}
          <path d="M84 318L70 402M396 318L410 402" stroke={INK} strokeWidth={13} strokeLinecap="round" />
          <path d="M84 318L70 402M396 318L410 402" stroke="#8a5a33" strokeWidth={6} strokeLinecap="round" />
          <Ink d={rect(40, 302, 400, 18, 5)} fill="#8a5a33" w={5} />
          <Ink d="M120 320H360L346 344L326 322L302 350L276 322L240 354L204 322L178 350L154 322L134 344Z" fill="#b8472f" w={4} off={[2, 2]} />
          {/* the lid, lined with star paper */}
          <Ink d="M78 196L104 66H376L402 196Z" fill="#b87a2c" w={5} off={[4, 3]} />
          <Ink d="M102 186L121 82H359L378 186Z" fill="#4a5535" w={4} off={[0, 0]} />
          {[
            [150, 108],
            [204, 128],
            [276, 108],
            [330, 132],
            [160, 158],
            [320, 168],
          ].map(([x, y]) => (
            <path key={x} d={`M${x} ${y - 8}L${x + 2.5} ${y - 2.5}L${x + 8} ${y}L${x + 2.5} ${y + 2.5}L${x} ${y + 8}L${x - 2.5} ${y + 2.5}L${x - 8} ${y}L${x - 2.5} ${y - 2.5}Z`} fill="#f2c46a" />
          ))}
          <Ink d="M252 112A25 25 0 1 0 252 158A20 20 0 1 1 252 112Z" fill="#f2c46a" w={3} off={[0, 0]} />
          {/* inside: the cylinder and its pins */}
          <Ink d={rect(84, 190, 312, 112, 4)} fill="#2b1b14" w={5} off={[0, 0]} />
          <Ink d={rect(100, 196, 280, 24, 10)} fill="#e0a23a" w={4} off={[0, 0]} />
          <path d="M108 202H372" stroke="#f7d98c" strokeWidth={3} strokeLinecap="round" />
          {Array.from({ length: 26 }, (_, i) => (
            <path key={i} d={ellipse(112 + i * 10.2, 206 + ((i * 7) % 11), 1.9)} fill={INK} />
          ))}
          {/* the crank */}
          <path d="M396 212H422V186" fill="none" stroke={INK} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M396 212H422V186" fill="none" stroke="#e0a23a" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
          <Ink d={ellipse(422, 178, 10, 11)} fill="#b8472f" w={4} off={[1, 1]} />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="piano-keys">
        {TEETH.map(({ midi, x, length }) => (
          <path key={midi} data-key={midi} data-rest="#d9c5a0" d={rect(x, 219, 7.6, length, 2)} fill="#d9c5a0" stroke={INK} strokeWidth={2} />
        ))}
      </Layer>
      <Layer view={VIEW}>
        <Baked id="rough-music-box-front">
          <Ink d={rect(76, 250, 328, 54, 5)} fill="#e0a23a" w={5} off={[4, 3]} />
          <path d={rect(90, 261, 300, 32, 5)} fill="none" stroke="#8a5a1e" strokeWidth={3.5} />
          <path d="M120 277C136 262 148 292 164 277M316 277C332 262 344 292 360 277" fill="none" stroke="#8a5a1e" strokeWidth={3.5} strokeLinecap="round" />
          <Ink d={ellipse(240, 277, 12)} fill={PAPER} w={3.5} off={[0, 0]} />
          <path d="M240 274V284" stroke={INK} strokeWidth={4} strokeLinecap="round" />
        </Baked>
      </Layer>
      <Layer view={VIEW}>
        <StudioCat x={-118} y={314} id="rough-cat-music-box" />
      </Layer>
    </>
  );
}
