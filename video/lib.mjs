import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

/** The newest headless Chromium Playwright has put on this machine, or the one in CHROME. */
function chrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const cache = join(homedir(), ".cache/ms-playwright");
  const dirs = readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell-")).sort((a, b) => b.split("-").pop() - a.split("-").pop());
  for (const d of dirs) for (const inner of readdirSync(join(cache, d))) {
    const exe = join(cache, d, inner, "chrome-headless-shell");
    if (existsSync(exe)) return exe;
  }
  throw new Error("No Chromium. Run: npx playwright install chromium-headless-shell");
}

export const browser = () =>
  chromium.launch({ executablePath: chrome(), args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio", "--font-render-hinting=none"] });

/** Finds the app's own session and engine from the outside, so src/ needs no hooks for the video. */
export const IN_PAGE = `
window.suitcase = () => {
  if (window.__suitcase) return window.__suitcase;
  const el = document.querySelector("main");
  const key = el && Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
  for (let f = key && el[key]; f; f = f.return)
    for (let h = f.memoizedState; h && typeof h === "object" && "next" in h; h = h.next) {
      const v = Array.isArray(h.memoizedState) ? h.memoizedState[0] : null;
      if (v && v.session && v.engine) return (window.__suitcase = v);
    }
  return null;
};`;
