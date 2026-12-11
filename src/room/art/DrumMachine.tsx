import { Baked } from "./Baked";
import { ellipse, Ink, INK, PAPER, rect } from "./ink";
import { Layer } from "./Layer";

const VIEW = "0 0 540 430";
const CORAL = "#d4573d";
const STEPS = Array.from({ length: 8 }, (_, i) => i);

function Pad({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <>
      <Ink d={ellipse(cx, cy, r)} fill={CORAL} w={5} off={[3, 2]} />
      <Ink d={ellipse(cx, cy, r * 0.74)} fill={PAPER} w={4} off={[0, 0]} />
      <path d={ellipse(cx, cy, r * 0.56)} fill="none" stroke="#c9a65a" strokeWidth={3} strokeDasharray="7 6" />
    </>
  );
}

/** A drum machine the size of a steamer trunk: three pads to hit and eight steps to light. */
export function DrumMachine() {
  return (
    <>
      <Layer view={VIEW}>
        <Baked id="rough-drum-machine">
          <path d="M136 372L392 420M404 372L148 420M112 420H176M364 420H428" stroke={INK} strokeWidth={13} strokeLinecap="round" />
          <path d="M136 372L392 420M404 372L148 420" stroke="#6d5238" strokeWidth={5} strokeLinecap="round" />
          <path d="M196 120V92Q196 80 208 80H332Q344 80 344 92V120" fill="none" stroke={INK} strokeWidth={14} strokeLinejoin="round" />
          <path d="M196 120V92Q196 80 208 80H332Q344 80 344 92V120" fill="none" stroke="#8a5a33" strokeWidth={6} strokeLinejoin="round" />
          <Ink d={rect(22, 116, 496, 262, 14)} fill="#3a2a20" w={6} off={[5, 4]} />
          <Ink d={rect(40, 132, 460, 230, 8)} fill="#6b4226" w={4} off={[0, 0]} />
          {/* display */}
          <Ink d={rect(356, 148, 128, 50, 5)} fill="#2b1b14" w={4} off={[0, 0]} />
          <path d="M372 184V172M388 184V160M404 184V168M420 184V176M436 184V164M452 184V170M468 184V178" stroke="#f2694c" strokeWidth={7} strokeLinecap="round" />
          {/* dials */}
          {[376, 420, 464].map((x, i) => (
            <g key={x}>
              <Ink d={ellipse(x, 234, 16)} fill="#e0a23a" w={4} off={[1, 1]} />
              <path d={`M${x} 234L${x + [-8, 2, 9][i]} ${234 - [8, 11, 7][i]}`} stroke={INK} strokeWidth={4} strokeLinecap="round" />
            </g>
          ))}
          <Ink d={rect(144, 148, 190, 34, 4)} fill={PAPER} w={4} off={[2, 2]} />
          <path d="M160 165H202M214 165H246M258 165H318" stroke={INK} strokeWidth={4} strokeLinecap="round" opacity={0.65} />
          {/* eight steps */}
          {STEPS.map((i) => (
            <Ink key={i} d={rect(358 + (i % 4) * 33, 270 + Math.floor(i / 4) * 42, 25, 32, 4)} fill={i % 4 === 0 ? CORAL : "#ead2a0"} w={3.5} off={[0, 0]} />
          ))}
        </Baked>
      </Layer>
      <Layer view={VIEW} part="kick">
        <Baked id="rough-pad-kick">
          <Pad cx={262} cy={278} r={72} />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="snare">
        <Baked id="rough-pad-snare">
          <Pad cx={122} cy={286} r={54} />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="hat">
        <Baked id="rough-pad-hat">
          <Pad cx={92} cy={184} r={36} />
        </Baked>
      </Layer>
    </>
  );
}
