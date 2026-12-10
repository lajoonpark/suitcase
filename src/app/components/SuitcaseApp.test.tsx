import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { promptExample } from "@/lang/fixtures/sad";
import { NEUTRAL_MIX } from "@/levers/levers";
import { SuitcaseApp } from "./SuitcaseApp";

const engine = vi.hoisted(() => ({ ended: null as null | (() => void), playing: false }));
const replies = vi.hoisted(() => ({ next: [] as (string | Error)[] }));

vi.mock("@/audio/engine", () => ({
  AudioEngine: class {
    preload = async () => {};
    start = async () => {};
    setMix = () => {};
    setBars = () => {};
    bpm = () => 70;
    nowBeat = () => 0;
    currentMix = () => NEUTRAL_MIX;
    isPlaying = () => engine.playing;
    play = () => {
      engine.playing = true;
    };
    stop = () => {
      engine.playing = false;
    };
    setOnEnded = (fn: (() => void) | null) => {
      engine.ended = fn;
    };
  },
}));
vi.mock("@/song/byok", async (original) => ({
  ...(await original<typeof import("@/song/byok")>()),
  composeWithKey: async function* () {
    const reply = replies.next.shift()!;
    if (typeof reply !== "string") throw reply;
    yield reply;
  },
}));

const recording = () => screen.getByText("Recording").hasAttribute("data-on");
const playSong = async () => {
  replies.next.push(promptExample);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /sad, lonely/ })));
};
const songEnds = () =>
  act(async () => {
    engine.playing = false;
    engine.ended?.();
  });

describe("SuitcaseApp", () => {
  beforeEach(() => {
    engine.playing = false;
    replies.next = [];
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    render(<SuitcaseApp />);
  });

  it("lights the recording lamp while a song plays and puts it out when the song ends", async () => {
    expect(recording()).toBe(false);
    await playSong();
    expect(recording()).toBe(true);
    await songEnds();
    expect(recording()).toBe(false);
    expect(screen.getByRole("button", { name: "Play again" })).toBeInTheDocument();
  });

  it("stays finished when a new song is refused after the last one ended", async () => {
    await playSong();
    await songEnds();
    replies.next.push(Object.assign(new Error("The music model is unavailable right now."), { status: 502, code: "upstream" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "New song" })));
    expect(recording()).toBe(false);
    expect(screen.getByRole("button", { name: "Play again" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/^The music model is unavailable right now\.$/);
  });

  it("says the song carries on when a new one is refused mid-song", async () => {
    await playSong();
    replies.next.push(Object.assign(new Error("The music model is unavailable right now."), { status: 502, code: "upstream" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "New song" })));
    expect(recording()).toBe(true);
    expect(screen.getByRole("status")).toHaveTextContent("The current take keeps playing.");
  });
});
