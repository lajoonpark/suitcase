import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CAT_MS, isMeow, isNight, rainAsk, RAIN_ASKS_FOR_STORM, useCurios } from "./curios";

const curios = () => useCurios.getState();

describe("curios", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useCurios.setState({ cat: "asleep", side: 1, rainAsks: 0, storm: false, bolts: 0 });
  });
  afterEach(() => vi.useRealTimers());

  it("hears a cat in meows, and only in meows", () => {
    for (const words of ["meow", "Meow!", "miaow miaow", "mrrp?", "meeeoww", "purr", "nyan~"]) expect(isMeow(words), words).toBe(true);
    for (const words of ["meow like a cat on a piano", "homeowner", "make it rain", ""]) expect(isMeow(words), words).toBe(false);
  });

  it("tells asking for rain from asking it to stop", () => {
    expect(rainAsk("make it rain")).toBe("more");
    expect(rainAsk("MORE RAIN")).toBe("more");
    expect(rainAsk("a thunderstorm please")).toBe("more");
    expect(rainAsk("stop the rain")).toBe("less");
    expect(rainAsk("no more rain")).toBe("less");
    expect(rainAsk("less rain")).toBe("less");
    expect(rainAsk("now make it hopeful")).toBeNull();
    expect(rainAsk("make it brainy")).toBeNull();
  });

  it("brings the storm inside on the fifth ask for rain, and a clear sky starts the count again", () => {
    for (let i = 1; i < RAIN_ASKS_FOR_STORM; i++) curios().askedForRain();
    expect(curios().storm).toBe(false);
    curios().askedForRain();
    expect(curios().storm).toBe(true);
    curios().clearSkies();
    expect(curios()).toMatchObject({ storm: false, rainAsks: 0 });
  });

  it("hisses when poked, then goes back to sleep", () => {
    curios().pokeCat();
    expect(curios().cat).toBe("hiss");
    vi.advanceTimersByTime(CAT_MS.hiss);
    expect(curios().cat).toBe("asleep");
    expect(curios().side).toBe(1);
  });

  it("turns over after a stretch, but not while it is hissing", () => {
    curios().pokeCat();
    curios().stretch();
    expect(curios().cat).toBe("hiss");
    vi.advanceTimersByTime(CAT_MS.hiss);
    curios().stretch();
    expect(curios().cat).toBe("stretch");
    vi.advanceTimersByTime(CAT_MS.stretch);
    expect(curios()).toMatchObject({ cat: "asleep", side: -1 });
  });

  it("is night until five in the morning", () => {
    expect(isNight(new Date(2026, 0, 1, 0, 30))).toBe(true);
    expect(isNight(new Date(2026, 0, 1, 4, 59))).toBe(true);
    expect(isNight(new Date(2026, 0, 1, 5, 0))).toBe(false);
    expect(isNight(new Date(2026, 0, 1, 23, 59))).toBe(false);
  });
});
