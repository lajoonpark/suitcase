export const PHRASE_BARS = 8;
const HALF = PHRASE_BARS / 2;

export type Part = "verse" | "chorus" | "bridge";

/** Eight bars each. A song can go on for as long as it likes, so after the last chorus it goes round again. */
const FORM: readonly Part[] = ["verse", "chorus", "verse", "chorus", "bridge", "chorus"];

const phraseOf = (bar: number) => Math.floor((bar - 1) / PHRASE_BARS);
const inPhrase = (bar: number) => (bar - 1) % PHRASE_BARS;

export const partAt = (bar: number): Part => FORM[phraseOf(bar) % FORM.length];

/** How many times this part was played before the phrase this bar is in. */
function timesBefore(bar: number): number {
  const part = partAt(bar);
  return Array.from({ length: phraseOf(bar) }, (_, p) => FORM[p % FORM.length]).filter((p) => p === part).length;
}

/**
 * The bar this one goes like: the second half of a part goes like its first
 * half, and a part that comes back goes like the first time it was played, so
 * it never drifts away from it. Null where something new begins.
 */
export function modelFor(bar: number): number | null {
  if (inPhrase(bar) >= HALF) return bar - HALF;
  const first = FORM.indexOf(partAt(bar));
  return phraseOf(bar) === first ? null : first * PHRASE_BARS + inPhrase(bar) + 1;
}

/** What to do where a part begins something new, in its first and its second two bars. */
const BEGIN: Record<Part, [string, string]> = {
  verse: [
    "The verse begins: the hook of the song and the first half of its chord loop.",
    "Answer the hook: the same rhythm as the two bars before, with a line that comes to rest. These two bars finish the chord loop, so that it leads back to its first chord.",
  ],
  chorus: [
    "The chorus begins, and it has to lift: a new four-bar chord loop in the same key, and a new hook, simpler than the verse's, higher up and with longer notes. Fuller drums.",
    "Finish the chorus's chord loop, and answer its hook in the same rhythm.",
  ],
  bridge: [
    "The bridge: a change of air before the last chorus. Begin on a chord that has had a rest, with longer notes, fewer of them, and lighter drums.",
    "Carry the bridge on in the same rhythm, with chords that lead back towards the home chord.",
  ],
};

const span = (from: number, to: number) => (from === to ? `Bar ${from}` : `Bars ${from}..${to}`);
const twoHalves = (bar: number) => Math.floor(inPhrase(bar) / 2) % 2;

/** The plan for bars `fromBar`..`toBar`, one line for every two bars of a part they touch. */
export function planFor(fromBar: number, toBar: number): string[] {
  const plan: string[] = [];
  for (let from = fromBar; from <= toBar; ) {
    const to = Math.min(toBar, Math.ceil(from / 2) * 2);
    const part = partAt(from);
    const model = modelFor(from);
    let what: string;
    if (model === null) what = BEGIN[part][twoHalves(from)];
    else {
      const like = `like ${span(model, model + to - from).toLowerCase()}`;
      if (inPhrase(from) < HALF) {
        what = `The ${part} is back, ${like}: the same chords and the same tune, so that it is recognised at once.${timesBefore(from) > 1 ? " One small thing is different this time: a richer chord, a busier bass, or an ornament in the tune." : ""}`;
      } else if (twoHalves(from) === 0) what = `Play the ${part}'s hook again, ${like}: the same chords, the same notes, the same rhythm.`;
      else what = `The same chords and rhythm ${like}, but let the tune end another way, so that the ${part} comes to a close.`;
    }
    const closes = to % PHRASE_BARS === 0 ? ` A small drum fill in bar ${to} leads into what comes next.` : "";
    plan.push(`${span(from, to)}: ${what}${closes}`);
    from = to + 1;
  }
  return plan;
}
