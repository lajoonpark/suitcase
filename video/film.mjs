// Films the app one frame at a time.
//   node film.mjs                 the whole film, every frame, into out/frames
//   node film.mjs --every 30      a quick look: one frame in 30
//   node film.mjs --dry           no pictures, only the log of what was played (out/log.json)
//   node film.mjs --part 1/3      a third of the frames, to run three at once
//   node film.mjs --from 20 --to 30
//   node film.mjs --dry --record  asks the live site for any answer there is no take of yet
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { browser, IN_PAGE } from "./lib.mjs";
import { actions, captions, fades, FIRST_BEAT, FPS, LENGTH, OPENING, pointer, PULL, shots } from "./plan.mjs";

const arg = (name, usual) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? usual : (process.argv[i + 1] ?? true);
};
const dry = process.argv.includes("--dry");
const record = process.argv.includes("--record");
const LIVE = process.env.LIVE ?? "https://suitcase.lajoonpark.com";
const every = Number(arg("every", 1));
const [part, parts] = String(arg("part", "1/1")).split("/").map(Number);
const from = Number(arg("from", 0));
const to = Number(arg("to", LENGTH));
const URL_ = process.env.APP ?? "http://localhost:3311";
const here = new URL(".", import.meta.url).pathname;
const frames = `${here}out/${arg("out", every === 1 ? "frames" : "look")}`;
mkdirSync(frames, { recursive: true });

// ── The AI's answers, recorded from the live site: takes/cat/<what was asked for>.txt ──
// An answer to a direction is named after it too: two quick directions can ask for the same bars.
const slug = (words) => words.toLowerCase().match(/[a-z0-9]+/g)?.join("-") ?? "";
const asked = [];
/** Answers being fetched from the live site. Time in the film waits for them, so a replay asks for the same things. */
const pending = new Set();
async function answerTo(body) {
  const req = JSON.parse(body);
  const name = req.mode === "new" ? "new" : `${req.mode} ${req.fromBar}-${req.toBar}${req.fresh ? ` fresh ${slug(req.direction ?? "")}` : ""}`;
  asked.push(name);
  const file = `${here}takes/cat/${name}.txt`;
  if (record && !existsSync(file)) {
    const fetching = (async () => {
      const res = await fetch(`${LIVE}/api/compose`, { method: "POST", headers: { "content-type": "application/json" }, body });
      const text = await res.text();
      if (!res.ok) throw new Error(`the live site said ${res.status} to "${name}": ${text}`);
      writeFileSync(file, text.trim() + "\n");
      console.log(`recorded: ${name}`);
    })();
    pending.add(fetching);
    await fetching.finally(() => pending.delete(fetching));
  }
  return readFileSync(file, "utf8").trim();
}

const b = await browser();
const page = await b.newPage({ viewport: { width: 1920, height: 1080 } });
page.on("pageerror", (e) => console.log("page error:", e.message));
await page.exposeFunction("__answerTo", answerTo);
await page.addInitScript({ path: `${here}clock.js` });
await page.addInitScript(IN_PAGE);
await page.addInitScript(() => {
  // The AI's answers come from the recordings, at about the speed it writes.
  const real = window.fetch.bind(window);
  window.fetch = async (url, init) => {
    if (String(url).includes("/api/tapes")) {
      await new Promise((r) => setTimeout(r, 350));
      return new Response(JSON.stringify({ id: "judging-lovingly" }), { status: 200 });
    }
    if (!String(url).includes("/api/compose")) return real(url, init);
    const text = await window.__answerTo(init.body);
    const fresh = JSON.parse(init.body).mode === "new";
    const chunks = text.match(/[\s\S]{1,14}/g);
    const wait = fresh ? 700 : 600;
    const each = (fresh ? 1900 : 900) / chunks.length;
    const encoder = new TextEncoder();
    const body = new ReadableStream({
      start(c) {
        chunks.forEach((chunk, i) =>
          setTimeout(() => {
            if (init.signal?.aborted) return;
            c.enqueue(encoder.encode(chunk));
            if (i === chunks.length - 1) c.close();
          }, wait + i * each),
        );
        init.signal?.addEventListener("abort", () => { try { c.error(new DOMException("Aborted", "AbortError")); } catch {} });
      },
    });
    return new Response(body, { status: 200 });
  };
  // Copying a link works in the film as it does for a visitor.
  Object.defineProperty(navigator, "clipboard", { value: { write: async (items) => { for (const i of items) await i.getType?.("text/plain"); }, writeText: async () => {} } });
});
await page.addInitScript({ path: `${here}camera.js` });
await page.goto(URL_, { waitUntil: "load" });
await page.waitForFunction(() => !!window.suitcase?.());
await page.evaluate(async () => {
  const { engine } = window.suitcase();
  await engine.preload();
  await Promise.all(["music box", "violin", "acoustic guitar", "electric guitar", "harp", "electric bass", "upright bass", "synth bass", "drum kit", "brushes", "drum machine", "upright piano"].map((s) => engine.samples(s)));
  await document.fonts.ready;
});
// The opening tune goes on as a finished tape; the camera rolls just before its first beat.
await page.evaluate((tape) => {
  const { session } = window.suitcase();
  if (!session.load(tape, "opening")) throw new Error("The opening tune can't be read");
}, OPENING);
await page.waitForTimeout(2500); // pictures of the instruments
await page.evaluate(() => window.film.hold());
await page.evaluate((plan) => window.film.setup(plan), { shots: [], captions, fades, pointer });
// Knobs aren't on the desk yet when the film starts; their place is.
await page.evaluate((shots) => window.film.plan(shots), shots);
await page.evaluate(async ({ FIRST_BEAT }) => {
  const { session, engine } = window.suitcase();
  session.play();
  await window.film.step(0);
  const lead = 4 * (60 / engine.bpm()) + 0.05;
  for (let ms = (lead - FIRST_BEAT) * 1000; ms > 0; ms -= 20) await window.film.step(Math.min(20, ms));
}, { FIRST_BEAT });
const zero = await page.evaluate(() => window.film.now() / 1000);

const cdp = await page.context().newCDPSession(page);
const total = Math.round(LENGTH * FPS);
const mine = [Math.floor(((part - 1) * total) / parts), Math.floor((part * total) / parts)];
const queue = [...actions].sort((a, b) => a.t - b.t);
let dragging = false;
let base = 0;
const spot = () => page.evaluate(() => window.film.pointer);
const started = Date.now();
let shot = 0;

for (let n = 0; n < Math.min(total, mine[1]); n++) {
  const t = n / FPS;
  if (t > to) break;
  if (pending.size) {
    await Promise.all(pending);
    await page.evaluate(() => window.film.step(0));
  }
  while (queue.length && queue[0].t <= t) {
    const a = queue.shift();
    if (a.do === "focus") await page.evaluate((s) => document.querySelector(s).focus({ preventScroll: true }), a.on);
    if (a.do === "key") await page.keyboard.type(a.ch);
    if (a.do === "enter") await page.keyboard.press("Enter");
    if (a.do === "escape") await page.keyboard.press("Escape");
    if (a.do === "end") await page.evaluate(() => window.suitcase().session.end());
    if (a.do === "press") {
      const p = await spot();
      if (dry) console.log(`press at ${t.toFixed(2)}:`, await page.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); return `${Math.round(x)},${Math.round(y)} ${e?.tagName} ${e?.getAttribute("class") ?? ""} ${e?.dataset?.spot ?? ""}`; }, p));
      await page.mouse.click(p.x, p.y);
      await page.evaluate(() => document.querySelector("dialog[open]") && window.film.raise());
    }
    if (a.do === "grab") {
      const p = await spot();
      base = p.y;
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      dragging = true;
      await page.evaluate(() => (window.film.holding = true));
    }
    if (a.do === "letgo") {
      await page.mouse.up();
      dragging = false;
      await page.evaluate(() => { window.film.holding = false; });
    }
  }
  if (dragging) {
    const k = Math.min(1, Math.max(0, (t - PULL.from) / (PULL.to - PULL.from)));
    const up = PULL.px * (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
    const p = await spot();
    await page.mouse.move(p.x, base - up);
    await page.evaluate((y) => (window.film.nudge = -y), up);
  }
  await page.evaluate(async ({ ms, t }) => {
    await window.film.step(ms);
    window.film.draw(t);
  }, { ms: 1000 / FPS, t });
  if (dry || n < mine[0] || n % every || t < from) continue;
  const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: every === 1 ? 96 : 80, optimizeForSpeed: true });
  writeFileSync(`${frames}/${String(n).padStart(5, "0")}.jpg`, Buffer.from(data, "base64"));
  if (++shot % 200 === 0) console.log(`part ${part}: ${shot} frames, ${((Date.now() - started) / shot / 1000).toFixed(2)} s each`);
}

if (part === parts || dry) {
  const log = await page.evaluate(() => ({ notes: window.film.notes, mixes: window.film.mixes, casts: window.film.casts, effects: window.film.effects, storms: window.film.storms, ridden: window.film.ridden ?? null }));
  const shift = (x) => ({ ...x, t: x.t - zero });
  writeFileSync(`${here}out/log.json`, JSON.stringify({ length: LENGTH, notes: log.notes.map(shift), mixes: log.mixes.map(shift), casts: log.casts.map(shift), effects: log.effects.map(shift), storms: log.storms.map(shift), ridden: log.ridden }));
  console.log(`asked for: ${asked.join(", ")}`);
  const s = await page.evaluate(() => { const { session: s } = window.suitcase(); return { state: s.state, live: s.live, bars: s.header?.bars, notice: s.notice, title: s.header?.title }; });
  console.log(JSON.stringify(s), `${log.notes.length} notes`);
}
console.log(`part ${part}: done in ${((Date.now() - started) / 1000).toFixed(0)} s`);
await b.close();
