import { LEVERS, type Lever, type LeverPull } from "@/music/types";

/** "tempo:-,space:+" -> [{lever:"tempo",dir:-1},{lever:"space",dir:1}]. Unknown levers and bad tokens are skipped. */
export function parseLevers(s: string): LeverPull[] {
  const pulls: LeverPull[] = [];
  for (const token of s.split(",")) {
    const m = /^\s*([a-z]+)\s*:\s*([+-])\s*$/i.exec(token);
    if (!m) continue;
    const lever = m[1].toLowerCase() as Lever;
    if (!LEVERS.includes(lever)) continue;
    pulls.push({ lever, dir: m[2] === "+" ? 1 : -1 });
  }
  return pulls;
}
