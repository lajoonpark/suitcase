export const PHRASE_BARS = 8;
const HALF = PHRASE_BARS / 2;

export type Part = "idea" | "contrast" | "return" | "new";

/** A song can go on for as long as it likes, so it goes round: idea, contrast, idea, somewhere new, idea... */
export function partAt(bar: number): Part {
  const phrase = Math.floor((bar - 1) / PHRASE_BARS);
  if (phrase === 0) return "idea";
  if (phrase % 2 === 0) return "return";
  return phrase % 4 === 1 ? "contrast" : "new";
}

/** What to do in the first and the second four bars of each part. */
const PLAN: Record<Part, [string, string]> = {
  idea: [
    "State the opening idea: a short progression and a tune worth coming back to.",
    "Answer the opening idea instead of repeating it: reach the close by other chords, with a tune that moves the other way.",
  ],
  contrast: [
    "Contrast. Leave the opening idea behind: start away from the home chord, on one of the chords that have had a rest, with a new progression, a new tune in another register and rhythm, and a different kick pattern.",
    "Carry the contrast further: another turn of its chords, not the same four bars again, building towards the close.",
  ],
  return: [
    "Bring the opening idea back, recognisable but not copied: its chords with one or two of them replaced, its tune decorated or moved up, a fuller bass and drums.",
    "Take the opening idea somewhere it did not go before: a new answer, with other chords on the way to the close.",
  ],
  new: [
    "Go somewhere the song has not been: chords that have had a rest, a slower or quicker change of chords than before, a bass line that walks or holds, and a tune built on one new rhythm.",
    "Stay in that new place and deepen it: move its chords on, and let the tune reach its highest or lowest point of the song.",
  ],
};

/** The plan for bars `fromBar`..`toBar`, one line for every four bars of a phrase they touch. */
export function planFor(fromBar: number, toBar: number): string[] {
  const plan: string[] = [];
  for (let from = fromBar; from <= toBar; ) {
    const to = Math.min(toBar, Math.ceil(from / HALF) * HALF);
    const half = Math.floor((from - 1) / HALF) % 2;
    const closes = to % PHRASE_BARS === 0 ? ` Close the phrase in bar ${to}, with a small drum fill into what comes next.` : "";
    plan.push(`${from === to ? `Bar ${from}` : `Bars ${from}..${to}`}: ${PLAN[partAt(from)][half]}${closes}`);
    from = to + 1;
  }
  return plan;
}
