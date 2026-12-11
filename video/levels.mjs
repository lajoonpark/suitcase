// Loudness second by second, and how close each attack in the sound is to the note that made it.
import { readFileSync } from "node:fs";
const here = new URL(".", import.meta.url).pathname;
const wav = readFileSync(`${here}out/sound.wav`);
const f = new Float32Array(wav.buffer.slice(wav.byteOffset + 44));
const log = JSON.parse(readFileSync(`${here}out/log.json`));
const rms = (a, b) => { let s = 0; const i0 = Math.max(0, Math.round(a * 48000)), i1 = Math.round(b * 48000); for (let i = i0; i < i1; i++) s += f[2 * i] ** 2 + f[2 * i + 1] ** 2; return 10 * Math.log10(s / (2 * (i1 - i0)) + 1e-12); };
console.log(Array.from({ length: log.length }, (_, s) => `${s}:${rms(s, s + 1).toFixed(0)}`).join(" "));
// Kicks stand clear: the loudest jump within 60 ms of where they should be.
const off = [];
for (const n of log.notes.filter((n) => n.e.instrument === "drums" && n.e.midi === 36)) {
  let best = [0, 0];
  for (let d = -0.06; d < 0.06; d += 0.002) { const jump = rms(n.t + d, n.t + d + 0.008) - rms(n.t + d - 0.008, n.t + d); if (jump > best[0]) best = [jump, d]; }
  off.push(best[1] * 1000);
}
console.log("kick attacks, ms from the note:", off.map((x) => x.toFixed(0)).join(" "));
