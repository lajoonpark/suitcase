import { create } from "zustand";

/**
 * The little things in the studio that answer when poked: the cat, the mug, the
 * back window, the fuse, and the storm that comes in if you keep asking for rain.
 * None of them needs the AI.
 */

/** What the cat is doing. Asleep is where it always goes back to. */
export type CatPose = "asleep" | "hiss" | "meow" | "stretch";

/** How many times the listener has to ask for rain in one song before it comes inside. */
export const RAIN_ASKS_FOR_STORM = 5;
/** How long each of the cat's moods lasts before it settles down again (ms). */
export const CAT_MS: Record<Exclude<CatPose, "asleep">, number> = { hiss: 1700, meow: 1500, stretch: 2600 };
/** Before five in the morning, the cat is up. */
const NIGHT_ENDS_HOUR = 5;

interface Curios {
  cat: CatPose;
  /** Which way the cat lies: 1 as drawn, -1 turned over. */
  side: 1 | -1;
  /** Late at night the cat lies awake and watches you. */
  night: boolean;
  /** Puffs of steam from the mug, counted. */
  steam: number;
  /** Times the back window was touched. */
  sky: number;
  /** Times the fuse blew. */
  fuse: number;
  /** Lightning strikes this storm. */
  bolts: number;
  /** Rain asked for this song. */
  rainAsks: number;
  storm: boolean;

  pokeCat(): void;
  meow(): void;
  /** The cat has slept through a long song: it stretches and turns over. */
  stretch(): void;
  setNight(night: boolean): void;
  puff(): void;
  touchSky(): void;
  blowFuse(): void;
  strike(): void;
  askedForRain(): void;
  /** No storm, and the count starts again. */
  clearSkies(): void;
}

let catTimer: ReturnType<typeof setTimeout> | undefined;

export const useCurios = create<Curios>((set, get) => {
  /** Put the cat in a mood for a while, then back to sleep (turned over, after a stretch). */
  const mood = (pose: Exclude<CatPose, "asleep">) => {
    clearTimeout(catTimer);
    set({ cat: pose });
    catTimer = setTimeout(() => set((s) => ({ cat: "asleep", side: pose === "stretch" ? (-s.side as 1 | -1) : s.side })), CAT_MS[pose]);
  };
  return {
    cat: "asleep",
    side: 1,
    night: false,
    steam: 0,
    sky: 0,
    fuse: 0,
    bolts: 0,
    rainAsks: 0,
    storm: false,

    pokeCat: () => {
      if (get().cat !== "hiss") mood("hiss");
    },
    meow: () => mood("meow"),
    stretch: () => {
      // A cat that is busy hissing at you doesn't stop to stretch.
      if (get().cat === "asleep") mood("stretch");
    },
    setNight: (night) => set({ night }),
    puff: () => set((s) => ({ steam: s.steam + 1 })),
    touchSky: () => set((s) => ({ sky: s.sky + 1 })),
    blowFuse: () => set((s) => ({ fuse: s.fuse + 1 })),
    strike: () => set((s) => ({ bolts: s.bolts + 1 })),
    askedForRain: () =>
      set((s) => {
        const rainAsks = s.rainAsks + 1;
        return { rainAsks, storm: s.storm || rainAsks >= RAIN_ASKS_FOR_STORM };
      }),
    clearSkies: () => set({ rainAsks: 0, storm: false, bolts: 0 }),
  };
});

/** Whether it is the middle of the night where the listener is. */
export const isNight = (date: Date): boolean => date.getHours() < NIGHT_ENDS_HOUR;

/** Words that are nothing but a cat's: "meow", "Miaow!!", "mrrp meow". */
export const isMeow = (words: string): boolean => /^\s*((me+o+w+|mia+o+w+|mew+|mrr+[pa]*|purr+|nya+n*)[\s!?.~,]*)+$/i.test(words);

/**
 * What a direction asks of the weather: more rain, the rain to stop, or nothing.
 * "make it rain", "rainier", "a storm" are more; "stop the rain", "no more rain" are less.
 */
export function rainAsk(direction: string): "more" | "less" | null {
  const d = direction.toLowerCase();
  if (!/\brain|storm|downpour|drizzle|thunder/.test(d)) return null;
  if (/\b(stop|no|less|without|end|dry|enough|quit|kill|lose)\b|\brain\s+(off|away)\b|\bless\s+rain|\bdon'?t\b/.test(d)) return "less";
  return "more";
}
