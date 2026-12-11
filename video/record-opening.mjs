// Has the live site write a whole song, and keeps it as a tape: node record-opening.mjs "<prompt>" <bars> <out.json>
import { writeFileSync } from "node:fs";
import { browser, IN_PAGE } from "./lib.mjs";

const [prompt, bars, out] = process.argv.slice(2);
const b = await browser();
const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
await page.addInitScript(IN_PAGE);
let asked = 0;
page.on("response", (r) => r.url().includes("/api/compose") && console.log(++asked, r.status()));
await page.goto("https://suitcase.lajoonpark.com");
await page.fill("#feeling", prompt);
await page.keyboard.press("Enter");
await page.waitForFunction((n) => { const s = window.suitcase()?.session; return s && (s.state === "error" || s.header?.bars >= n); }, Number(bars), { timeout: 180_000 });
await page.evaluate(() => window.suitcase().session.end());
await page.waitForFunction(() => !window.suitcase().session.live, null, { timeout: 60_000 });
const tape = await page.evaluate(() => window.suitcase().session.record());
writeFileSync(out, JSON.stringify(tape, null, 1));
console.log(tape.program);
await b.close();
