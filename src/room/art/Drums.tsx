import { Baked } from "./Baked";
import { ellipse, Ink, INK, PAPER, rect } from "./ink";
import { Layer } from "./Layer";

const VIEW = "0 0 540 430";
const CORAL = "#d4573d";
const CREAM = "#e3c48f";

const Stand = ({ x, top }: { x: number; top: number }) => (
  <path d={`M${x} ${top}V384M${x} 376L${x - 32} 414M${x} 376L${x + 32} 414`} stroke={INK} strokeWidth={6} strokeLinecap="round" fill="none" />
);

/** A pair of wire brushes resting on the snare. */
const Brush = ({ turn }: { turn: number }) => (
  <g transform={`rotate(${turn} 132 250)`}>
    <path d="M132 250L118 206M132 250L125 203M132 250L132 202M132 250L139 203M132 250L146 206" stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
    <path d="M132 250V286" stroke={INK} strokeWidth={11} strokeLinecap="round" />
    <path d="M132 252V285" stroke="#b8472f" strokeWidth={5} strokeLinecap="round" />
  </g>
);

/**
 * The drum kit, with the hi-hat, snare and kick free to move: coral for sticks,
 * cream with coral rims for brushes.
 */
export function Drums({ brushes = false }: { brushes?: boolean }) {
  const SHELL = brushes ? CREAM : CORAL;
  const kit = brushes ? "brushes" : "kit";
  return (
    <>
      <Layer view={VIEW}>
        <Baked id={`rough-${kit}`}>
          <Stand x={78} top={172} />
          <Stand x={132} top={282} />
          <Stand x={474} top={92} />
          <Ink d={ellipse(474, 88, 62, 13)} fill="#e0a23a" w={4} />
          <Ink d={ellipse(474, 84, 11, 6)} fill="#f2c46a" w={3} off={[0, 0]} />
          {/* toms */}
          <path d="M270 190V236" stroke={INK} strokeWidth={8} />
          <Ink d="M166 138L174 206Q218 226 262 206L258 138Z" fill={SHELL} w={5} />
          <Ink d={ellipse(212, 138, 46, 14)} fill={PAPER} w={5} off={[2, 1]} />
          <Ink d="M282 138L278 206Q322 226 366 206L374 138Z" fill={SHELL} w={5} />
          <Ink d={ellipse(328, 138, 46, 14)} fill={PAPER} w={5} off={[2, 1]} />
          {/* floor tom */}
          <path d="M384 290V412M484 290V412" stroke={INK} strokeWidth={6} strokeLinecap="round" />
          <Ink d="M378 252V372Q434 396 490 372V252Z" fill={SHELL} w={5} />
          <Ink d={ellipse(434, 252, 56, 16)} fill={PAPER} w={5} off={[2, 1]} />
          <path d="M400 284V356M434 292V366M468 284V356" stroke={INK} strokeWidth={3} opacity={0.6} />
          {brushes && (
            <path d="M172 190Q218 212 264 190M276 190Q322 212 368 190M379 356Q434 380 489 356" fill="none" stroke={CORAL} strokeWidth={7} />
          )}
          <path d={ellipse(78, 182, 46, 9)} fill="#b87a2c" stroke={INK} strokeWidth={4} />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="kick">
        <Baked id={`rough-${kit}-kick`}>
          <path d="M198 394L176 420M342 394L364 420" stroke={INK} strokeWidth={8} strokeLinecap="round" />
          <Ink d={ellipse(270, 316, 102, 102)} fill={CORAL} w={6} off={[4, 3]} />
          <Ink d={ellipse(270, 316, 84, 84)} fill={PAPER} w={4} off={[0, 0]} />
          <path d={ellipse(270, 316, 70)} fill="none" stroke="#c9a65a" strokeWidth={4} strokeDasharray="10 8" />
          {/* a little suitcase on the drum head */}
          <path d="M252 296V286Q252 282 256 282H284Q288 282 288 286V296" fill="none" stroke={INK} strokeWidth={5} />
          <Ink d={rect(228, 296, 84, 52, 6)} fill="#e0a23a" w={4} off={[2, 2]} />
          <path d="M228 316H312" stroke={INK} strokeWidth={3} />
          <path d={rect(244, 311, 8, 11)} fill={INK} />
          <path d={rect(288, 311, 8, 11)} fill={INK} />
        </Baked>
      </Layer>
      <Layer view={VIEW} part="snare">
        <Baked id={`rough-${kit}-snare`}>
          <Ink d="M86 250V284Q132 302 178 284V250Z" fill={SHELL} w={5} />
          <Ink d={ellipse(132, 250, 46, 13)} fill={PAPER} w={5} off={[2, 1]} />
          <path d="M100 264V286M132 268V292M164 264V286" stroke={INK} strokeWidth={3} opacity={0.6} />
          {brushes && (
            <>
              <Brush turn={-128} />
              <Brush turn={-58} />
            </>
          )}
        </Baked>
      </Layer>
      <Layer view={VIEW} part="hat">
        <Baked id={`rough-${kit}-hat`}>
          <path d="M78 150V180" stroke={INK} strokeWidth={5} />
          <Ink d={ellipse(78, 170, 48, 10)} fill="#f2c46a" w={4} off={[2, 1]} />
          <Ink d={ellipse(78, 163, 10, 5)} fill="#e0a23a" w={3} off={[0, 0]} />
        </Baked>
      </Layer>
    </>
  );
}

export const Brushes = () => <Drums brushes />;
