import { Baked } from "./Baked";
import { ellipse, Ink, INK, PAPER, rect } from "./ink";
import { Layer } from "./Layer";

const VIEW = "0 0 330 500";
const WHITE = Array.from({ length: 15 }, (_, i) => 42 + i * 17);
const BLACK = WHITE.filter((_, i) => i < 14 && ![2, 6, 9, 13].includes(i));

/** A bass synthesizer on a crossed stand, with a second box of patch leads on top. */
export function SynthBass() {
  return (
    <>
      <Layer view={VIEW}>
        <Baked id="rough-synth-stand">
          <path d="M66 366L262 486M264 366L68 486M42 488H92M238 488H288" stroke={INK} strokeWidth={13} strokeLinecap="round" />
          <path d="M66 366L262 486M264 366L68 486" stroke="#6d5238" strokeWidth={5} strokeLinecap="round" />
          <path d="M296 350C330 372 326 462 300 484" fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="bass-body">
        <Baked id="rough-synth">
          {/* the box on top */}
          <Ink d={rect(56, 174, 218, 78, 6)} fill="#4a2d1c" w={5} off={[4, 3]} />
          <Ink d={rect(68, 184, 194, 58, 3)} fill="#2b1b14" w={3} off={[0, 0]} />
          {Array.from({ length: 21 }, (_, i) => (
            <path key={i} d={ellipse(84 + (i % 7) * 27, 197 + Math.floor(i / 7) * 16, 4.2)} fill="none" stroke="#d8c49a" strokeWidth={2.6} />
          ))}
          <path d="M84 197C92 250 130 246 138 213" fill="none" stroke="#f2694c" strokeWidth={5} strokeLinecap="round" />
          <path d="M165 197C176 264 226 258 219 213" fill="none" stroke="#e0a23a" strokeWidth={5} strokeLinecap="round" />
          <path d="M111 229C130 150 180 160 192 229" fill="none" stroke="#4fcab6" strokeWidth={5} strokeLinecap="round" />
          {/* the synth */}
          <Ink d={rect(22, 254, 286, 118, 7)} fill="#7d55b0" w={6} off={[4, 3]} />
          <Ink d={rect(14, 250, 18, 124, 4)} fill="#8a5a33" w={4.5} off={[1, 1]} />
          <Ink d={rect(298, 250, 18, 124, 4)} fill="#8a5a33" w={4.5} off={[1, 1]} />
          <path d="M44 268H286" stroke="#b58ae6" strokeWidth={3} strokeLinecap="round" />
          {[62, 100, 138, 176].map((x, i) => (
            <g key={x}>
              <Ink d={ellipse(x, 293, 13)} fill={PAPER} w={4} off={[0, 0]} />
              <path d={`M${x} 293L${x + [-6, 5, 7, -2][i]} ${293 - [7, 8, 5, 9][i]}`} stroke={INK} strokeWidth={4} strokeLinecap="round" />
            </g>
          ))}
          {[208, 226, 244, 262].map((x, i) => (
            <g key={x}>
              <path d={`M${x} 280V308`} stroke={INK} strokeWidth={5} strokeLinecap="round" />
              <Ink d={rect(x - 7, 284 + ((i * 11) % 17), 14, 8, 2)} fill="#e0a23a" w={2.5} off={[0, 0]} />
            </g>
          ))}
          <Ink d={ellipse(283, 290, 5)} fill="#f2694c" w={2.5} off={[0, 0]} />
          <Ink d={rect(38, 318, 260, 50, 2)} fill={INK} w={3} off={[0, 0]} />
          {WHITE.map((x) => (
            <path key={x} d={rect(x, 320, 15.4, 45, 2)} fill={PAPER} />
          ))}
          {BLACK.map((x) => (
            <path key={x} d={rect(x + 11.5, 320, 9.5, 27, 1.5)} fill={INK} />
          ))}
        </Baked>
      </Layer>
    </>
  );
}
