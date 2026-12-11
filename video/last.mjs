// When each bar starts in the film, from the log: the cuts are timed to these.
import { readFileSync } from "node:fs";
const { notes } = JSON.parse(readFileSync(new URL("out/log.json", import.meta.url)));
const song2 = notes.filter((n) => n.t > 25);
const bars = new Map();
for (const n of song2) { const b = Math.floor(n.e.startBeat / 4) + 1; bars.set(b, Math.min(bars.get(b) ?? 1e9, n.t)); }
console.log([...bars].map(([b, t]) => `${b}: ${t.toFixed(2)}`).join("  "));
