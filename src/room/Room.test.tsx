import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { castFrom, chairOf, DEFAULT_CAST, SOUND_NAMES } from "@/band/sounds";
import { NEUTRAL_MIX } from "@/levers/levers";
import { Timeline } from "@/music/timeline";
import type { MixState } from "@/music/types";
import { ev } from "@/test/helpers";
import { Room } from "./Room";

let frames: FrameRequestCallback[] = [];
/** One animation frame. */
const frame = () => act(() => frames.splice(0).forEach((fn) => fn(0)));

function studio(mix: MixState = NEUTRAL_MIX) {
  const timeline = new Timeline();
  timeline.add([ev("piano", 69, 0, 2), ev("guitar", 60, 0, 2), ev("bass", 40, 0, 2), ev("drums", 36, 0), ev("drums", 38, 0), ev("drums", 42, 0)]);
  const state = { mix, playing: true };
  const clock = { nowBeat: () => 0.13, bpm: () => 90, isPlaying: () => state.playing, currentMix: () => state.mix };
  const room = (cast = DEFAULT_CAST) => <Room timeline={timeline} clock={clock} scale="minor" cast={cast} />;
  const view = render(room());
  const chair = (name: string) => view.container.querySelector(`[data-chair="${name}"]`)!;
  return { ...view, state, chair, recast: (...sounds: (typeof SOUND_NAMES)[number][]) => view.rerender(room(castFrom(sounds))) };
}

describe("Room", () => {
  beforeEach(() => {
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => frames.push(fn));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("changes only the instrument that was swapped", () => {
    const s = studio();
    const [piano, guitar] = [s.chair("piano").querySelector("svg"), s.chair("guitar").querySelector("svg")];
    s.recast("violin");
    expect(s.chair("piano").querySelector("svg")).not.toBe(piano);
    expect(s.chair("guitar").querySelector("svg")).toBe(guitar);
  });

  it.each(SOUND_NAMES)("moves something on the %s when it plays", (sound) => {
    const s = studio();
    s.state.playing = false;
    s.recast(sound);
    frame();
    const drawing = s.chair(chairOf(sound)).querySelector("[data-glow] + div")!;
    const atRest = drawing.innerHTML;
    s.state.playing = true;
    frame();
    expect(drawing.innerHTML).not.toBe(atRest);
  });

  it("dims the player who sits out, and nobody else", () => {
    const s = studio();
    frame();
    s.state.mix = { ...NEUTRAL_MIX, out: ["bass"] };
    frame();
    expect([...s.container.querySelectorAll("[data-out]")]).toEqual([s.chair("bass")]);
    s.state.mix = NEUTRAL_MIX;
    frame();
    expect(s.container.querySelectorAll("[data-out]")).toHaveLength(0);
  });

  it("shows rain on the window at mix.rain opacity, paused when dry", () => {
    const s = studio({ ...NEUTRAL_MIX, rain: 0.6 });
    frame();
    const rain = s.container.querySelector<HTMLElement>('[data-light="rain"]')!;
    expect(Number(rain.style.opacity)).toBeCloseTo(0.6);
    expect(rain).toHaveAttribute("data-raining");
    s.state.mix = { ...NEUTRAL_MIX, rain: 0 };
    frame();
    expect(Number(rain.style.opacity)).toBe(0);
    expect(rain).not.toHaveAttribute("data-raining");
  });
});
