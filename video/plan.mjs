// The film, second by second. Everything a retake might change is here.
import { readFileSync } from "node:fs";

export const FPS = 60;
export const LENGTH = 82;

export const PROMPT = "my cat is judging me but in a loving way";
/** Asked for, more and more loudly, until it rains inside (src/room/curios.ts: five asks in one song). */
export const WISHES = ["make it rain", "more rain", "even more rain", "MORE RAIN PLEASE", "RAIN!!!!!"];

/** Seconds at which things happen. */
const SUBMIT = 24.9;
const KNOB = 31.2;
/** The pointer pokes the cat. */
const POKE = 40.3;
const WISHED = 45.4;
/** Enter, for each ask after the first: quicker and quicker. */
const ASKS = [WISHED + 7.2, WISHED + 10.0, WISHED + 12.6, WISHED + 15.2];
/** The keys of each later ask, quicker as they get louder. */
const ASK_KEYS = ASKS.map((at, i) => typedBy(WISHES[i + 1], at, 17 + i));
/** The fifth ask: the storm comes in. */
const STORM = ASKS.at(-1);
export const END_SONG = STORM + 7.0;
const HOME = END_SONG + 0.6;
const CARD = HOME + 7.15;

// ── The opening tune: the AI's "First Hello", its bars put in an order that lets the players walk in one by one. ──
const hello = JSON.parse(readFileSync(new URL("takes/opening.json", import.meta.url)));
const BARS = [1, 2, 7, 8, 1, 6, 7, 8, 9]; // which of the AI's bars plays in each place
const ENTERS = { bass: 1, guitar: 2, piano: 3, drums: 5 };
function opening() {
  const lines = hello.program.split("\n");
  const head = lines.slice(0, lines.findIndex((l) => l.startsWith("], [")));
  head[0] = head[0].replace(/, \d+, \[$/, `, ${BARS.length}, [`);
  const body = lines.slice(head.length + 1, -1).map((l) => l.replace(/,$/, ""));
  const barOf = (l) => Number(/^Note\("\w+", "[^"]+", (\d+)/.exec(l)?.[1] ?? /^Chord\("[^"]+", (\d+)/.exec(l)?.[1]);
  const drums = body.filter((l) => l.startsWith("DrumPattern"));
  const groove = /"([^"]+)", "([^"]+)", "([^"]+)"/.exec(drums[0])[0];
  const finale = /"([^"]+)", "([^"]+)", "([^"]+)"/.exec(drums.at(-1))[0];
  const parts = [`DrumPattern(${ENTERS.drums}, ${BARS.length - ENTERS.drums}, ${groove})`, `DrumPattern(${BARS.length}, 1, ${finale})`];
  BARS.forEach((from, i) => {
    const bar = i + 1;
    for (const l of body.filter((l) => !l.startsWith("DrumPattern") && barOf(l) === from)) {
      const who = l.startsWith("Chord") ? "guitar" : /"(\w+)"/.exec(l)[1];
      if (bar >= ENTERS[who]) parts.push(l.replace(/^(Note\("\w+", "[^"]+", |Chord\("[^"]+", )\d+/, `$1${bar}`));
    }
  });
  return { ...hello, prompt: "meeting a little band, one player at a time", program: [...head, "], [", parts.join(",\n"), "])"].join("\n") };
}
export const OPENING = opening();
/** The first beat sounds this long after the film starts. */
export const FIRST_BEAT = 0.8;
const bar = (n) => FIRST_BEAT + (n - 1) * 2.4; // 100 BPM

const WIDE = ["glass", 0.5, 0.5, 1];
/** Where the cat answers a touch. */
const CAT = '[data-spot="cat"]';

/** What the camera looks at: a thing, the spot on it (fractions), how close. The second pose is where a slow push ends. */
export const shots = [
  { t: 0, move: 0.1, drift: 3.6, from: ["bass", 0.5, 0.7, 5.4, { blur: 1.6, in: 1 }], to: ["bass", 0.5, 0.6, 3.3, { blur: 1.6, in: 1 }] },
  { t: bar(2) - 0.45, move: 0.9, drift: 3, from: ["guitar", 0.5, 0.64, 3.4, { blur: 1.6, in: 1 }], to: ["guitar", 0.5, 0.66, 4.6, { blur: 1.6, in: 1 }] },
  { t: bar(3) - 0.45, move: 1.0, drift: 2.6, from: ["piano", 0.46, 0.56, 3.6, { blur: 1.3, in: 1 }], to: ["piano", 0.56, 0.56, 4.2, { blur: 1.3, in: 1 }] },
  { t: bar(4) - 0.1, move: 1.5, drift: 3.4, from: ["piano", 0.66, 0.2, 3.6, { blur: 1.3, in: 1 }], to: ["piano", 0.74, 0.12, 4.4, { blur: 1.3, in: 1 }] },
  { t: bar(5) - 0.5, move: 1.0, drift: 2.4, from: ["drums", 0.3, 0.5, 2.9, { blur: 1.4, in: 1 }], to: ["drums", 0.34, 0.52, 3.1, { blur: 1.4, in: 1 }] },
  { t: bar(6) - 0.3, move: 1.2, drift: 2.4, from: ["drums", 0.5, 0.66, 3.4, { blur: 1.6, in: 1 }], to: ["drums", 0.5, 0.68, 4.8, { blur: 1.6, in: 1 }] },
  { t: bar(7) - 0.7, move: 1.7, from: WIDE },
  // the text box
  { t: 20.6, move: 1.3, drift: 4, from: ["prompt", 0.5, 0.36, 2.5], to: ["prompt", 0.5, 0.34, 2.75] },
  // a new band
  { t: SUBMIT + 0.35, move: 1.1, drift: 4, from: ["glass", 0.5, 0.36, 1.42], to: ["glass", 0.47, 0.36, 1.55] },
  // its knobs
  { t: KNOB - 1.5, move: 1.2, drift: 5, from: [".knob-row", 0.5, 0.3, 2.2], to: [".knob-row", 0.42, 0.34, 2.5] },
  // one note, all the way down
  { t: KNOB + 3.1, move: 1.1, ride: 2.3 },
  // the cat, asleep under the music box's table, proves the prompt right
  { t: POKE - 1.7, move: 1.0, drift: 3.4, from: [CAT, 0.5, 0.2, 3.3], to: [CAT, 0.52, 0.25, 3.8] },
  { t: WISHED - 2.6, move: 1.0, drift: 3, from: ["prompt", 0.5, 0.36, 2.5], to: ["prompt", 0.5, 0.34, 2.7] },
  // rain: the window, then the knob it brought
  { t: WISHED + 0.35, move: 1.1, drift: 4, from: ["room", 0.24, 0.36, 2.05], to: ["room", 0.2, 0.33, 3.1] },
  { t: WISHED + 4.4, move: 1.0, drift: 3, from: [".knob-row", 0.5, 0.5, 2.1], to: [".knob-row", 0.62, 0.5, 2.4] },
  // more, and more: quick cuts between the words and the window, a little closer each time
  ...ASKS.flatMap((at, i) => [
    { t: Math.min(at - 1.4, ASK_KEYS[i][0].t - 0.4), move: 0.45, drift: 1.4, from: ["prompt", 0.5, 0.36, 2.6 + 0.1 * i], to: ["prompt", 0.5, 0.35, 2.75 + 0.1 * i] },
    ...(at === STORM ? [] : [{ t: at + 0.3, move: 0.45, drift: 2.4, from: ["room", 0.22, 0.35, 2.3 + 0.25 * i, { in: 1 }], to: ["room", 0.21, 0.34, 2.55 + 0.25 * i, { in: 1 }] }]),
  ]),
  // and it rains inside
  { t: STORM + 0.3, move: 0.9, drift: 6.4, from: ["room", 0.5, 0.56, 1.7, { in: 1 }], to: ["room", 0.53, 0.6, 1.95, { in: 1 }] },
  { t: HOME - 1.0, move: 1.2, from: WIDE },
  { t: CARD - 1.6, move: 2.4, drift: 8, from: ["room", 0.677, 0.66, 2.5], to: ["room", 0.677, 0.67, 2.75] },
];

const TALK = "#feeling";
export const pointer = [
  { t: SUBMIT - 1.3, x: 1500, y: 1140, jump: true },
  { t: SUBMIT - 0.95, move: 0.75, on: ["form button", "New song"], press: [SUBMIT - 0.06] },
  { t: SUBMIT + 0.3, hide: true, on: ["form button", "New song"] },
  { t: KNOB - 0.9, move: 0.8, on: ['[role="slider"]', "judging me"], fy: 0.72, pulls: true },
  { t: KNOB + 3.0, hide: true, on: ['[role="slider"]', "judging me"], fy: 0.72, pulls: true },
  { t: POKE - 1.0, x: 1500, y: 1140, jump: true },
  { t: POKE - 0.85, move: 0.75, on: CAT, fx: 0.55, fy: 0.45, press: [POKE] },
  { t: POKE + 1.0, hide: true, on: CAT, fx: 0.55, fy: 0.45 },
  { t: HOME - 0.1, move: 0.8, on: ["button", "Take it home"], press: [HOME + 0.8] },
  { t: HOME + 1.7, move: 0.6, on: ["dialog button", "Copy a link"], press: [HOME + 2.6] },
  { t: HOME + 4.05, hide: true, on: ["dialog button", "Copy a link"] },
];

export const captions = [
  { t: bar(7) + 1.0, until: bar(9) + 0.3, text: "welcome to your suitcase.", x: 960, y: 250, size: 104, tilt: -2 },
  { t: 21.6, until: SUBMIT + 0.1, text: "tell us how you feel", x: 1180, y: 190, size: 84, tilt: 1.4 },
  { t: SUBMIT + 2.2, until: KNOB - 1.6, text: "we’ll make it up as we go", x: 960, y: 930, size: 80, tilt: -1.4 },
  { t: KNOB - 0.6, until: KNOB + 2.9, text: "we even build the knobs", x: 960, y: 120, size: 80, tilt: 1.2 },
  { t: KNOB + 4.4, until: POKE - 1.8, text: "every note, live", x: 460, y: 220, size: 80, tilt: -2 },
  { t: WISHED + 1.6, until: WISHED + 4.4, text: "change your mind? just say so", x: 960, y: 930, size: 76, tilt: -1.2, kind: "mustard" },
  { t: HOME + 1.9, until: HOME + 4.25, text: "and it’s yours to keep", x: 960, y: 930, size: 80, tilt: 1.4 },
  { t: CARD, until: 999, text: "Suitcase", x: 960, y: 185, size: 230, tilt: -2, kind: "title" },
  { t: CARD + 0.7, until: 999, text: "suitcase.lajoonpark.com", x: 960, y: 880, size: 80, tilt: -1.2 },
  { t: CARD + 1.3, until: 999, text: "built with OpenUI", x: 960, y: 994, size: 50, tilt: 0, kind: "plain" },
];

export const fades = [
  { name: "dark", t: 0, over: 0.9, to: 0 },
  { name: "notes", t: bar(7) - 0.6, over: 1.1, to: 1 },
  { name: "names", t: bar(7) - 0.2, over: 1.1, to: 1 },
  // thinner notes over the cat
  { name: "notes", t: POKE - 1.7, over: 0.8, to: 0.3 },
  { name: "notes", t: WISHED - 2.6, over: 0.8, to: 1 },
  // thinner notes, so the rain can be seen
  { name: "notes", t: WISHED + 0.6, over: 1, to: 0.5 },
  // thinner still while it rains inside
  { name: "notes", t: STORM + 0.2, over: 0.8, to: 0.3 },
  { name: "notes", t: HOME - 1.0, over: 1, to: 1 },
  { name: "names", t: CARD - 0.95, over: 0.6, to: 0 },
  { name: "notes", t: CARD - 0.95, over: 0.75, to: 0 },
  { name: "card", t: CARD - 1.0, over: 1.4, to: 1 },
];

/** A person at the keyboard, timed so the last key goes down `before` seconds ahead of `end`. */
function typedBy(text, end, perSec, before = 0.18) {
  const keys = typing(text, 0, perSec);
  const took = keys.at(-1).t;
  return keys.map((k) => ({ ...k, t: k.t + end - before - took }));
}

/** A person at the keyboard: quick, not even. */
export function typing(text, from, perSec) {
  let t = from;
  return [...text].map((ch, i) => {
    const at = t;
    t += (1 / perSec) * (0.7 + 0.6 * ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 1.1 + (ch === " " ? 0.35 : 0));
    return { t: at, ch };
  });
}

/** What the person does, for real, in the app. `press`: a mouse press where the pointer stands. */
export const actions = [
  { t: 21.5, do: "focus", on: TALK },
  ...typing(PROMPT, 21.7, 19).map((k) => ({ ...k, do: "key" })),
  { t: SUBMIT, do: "press" },
  { t: KNOB, do: "grab" },
  { t: KNOB + 2.5, do: "letgo" },
  { t: POKE + 0.04, do: "press" },
  { t: WISHED - 1.75, do: "focus", on: TALK },
  ...typing(WISHES[0], WISHED - 1.5, 13).map((k) => ({ ...k, do: "key" })),
  { t: WISHED, do: "enter" },
  ...ASKS.flatMap((at, i) => [
    { t: Math.min(at - 1.3, ASK_KEYS[i][0].t - 0.2), do: "focus", on: TALK },
    ...ASK_KEYS[i].map((k) => ({ ...k, do: "key" })),
    { t: at, do: "enter" },
  ]),
  { t: END_SONG, do: "end" },
  { t: HOME + 0.84, do: "press" },
  { t: HOME + 2.64, do: "press" },
  { t: HOME + 4.5, do: "escape" },
];
/** How far the pointer pulls the knob up, in pixels on screen, over the time it is held. */
export const PULL = { from: KNOB + 0.15, to: KNOB + 2.2, px: 84 };
/** The soft ticks of the knob as it turns. */
export const KNOB_NOTCHES = Array.from({ length: 9 }, (_, i) => PULL.from + 0.35 + i * 0.15);
