// Makes the film's sound from out/log.json: node sound.mjs  ->  out/sound.wav
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { browser } from "./lib.mjs";
import { actions, captions, KNOB_NOTCHES, pointer } from "./plan.mjs";

const here = new URL(".", import.meta.url).pathname;
const { build } = createRequire(`${here}../package.json`)("esbuild");
const log = JSON.parse(readFileSync(`${here}out/log.json`));

const cues = [
  ...actions.filter((a) => a.do === "key").map((a) => ({ t: a.t, kind: "key", level: 1.9 })),
  ...actions.filter((a) => a.do === "enter").map((a) => ({ t: a.t, kind: "key", level: 2.6 })),
  ...pointer.flatMap((p) => p.press ?? []).map((t) => ({ t, kind: "click" })),
  ...captions.filter((c) => c.kind !== "plain").map((c) => ({ t: c.t + 0.1, kind: "tape" })),
  ...KNOB_NOTCHES.map((t) => ({ t, kind: "notch" })),
];
// The new players land with a thump, one after the other.
// The band arrives with the first cast after the opening that changes who plays (directions can bring players later on).
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const arrival = log.casts.find((c, i) => c.t > 20 && i > 0 && !same(c.cast, log.casts[i - 1].cast)).t;
for (let i = 0; i < 4; i++) cues.push({ t: arrival + 0.14 + i * 0.13, kind: "thump", level: [0.9, 0.7, 0.8, 1][i] });
// Four on the sticks before the second song: the bar the app waits.
const second = log.notes.find((n) => n.t > 25);
const beat = 60 / 92;
for (let i = 4; i >= 1; i--) cues.push({ t: second.t - i * beat, kind: "stick", level: i === 4 ? 2 : 1.6 });

const bundle = await build({ entryPoints: [`${here}sound-page.ts`], bundle: true, write: false, format: "iife", tsconfig: `${here}../tsconfig.json`, nodePaths: [`${here}../node_modules`] });
const b = await browser();
const page = await b.newPage();
page.on("pageerror", (e) => console.log("page error:", e.message));
await page.goto(`${process.env.APP ?? "http://localhost:3311"}/favicon.ico`);
await page.addScriptTag({ content: bundle.outputFiles[0].text });
const base64 = await page.evaluate(([log, cues]) => window.renderFilm(log, cues), [log, cues]);
writeFileSync(`${here}out/sound.wav`, Buffer.from(base64, "base64"));
await b.close();
console.log(`${log.notes.length} notes, ${cues.length} small sounds, ${log.effects?.length ?? 0} from the studio: ${(log.effects ?? []).map((e) => `${e.effect} ${e.t.toFixed(2)}`).join(", ")}`);
