import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, onTestFinished, vi, type Mock } from "vitest";
import { useBandStore } from "@/band/bandStore";
import { useCurios } from "@/room/curios";
import type { Cast } from "@/band/sounds";
import { promptExample } from "@/lang/fixtures/sad";
import { NEUTRAL_MIX } from "@/levers/levers";
import type { MixState } from "@/music/types";
import { useShelf } from "@/tape/shelf";
import { tapeFacts, tapeTitle, type SharedTape } from "@/tape/tape";
import { openDialogs, openPopovers, tape } from "@/test/helpers";
import { SuitcaseApp } from "./SuitcaseApp";

const engine = vi.hoisted(() => ({
  ended: null as null | (() => void),
  playing: false,
  beat: 0,
  mix: null as MixState | null,
  cast: null as Cast | null,
  rendered: null as Cast | null,
  effects: [] as string[],
  storm: false,
}));
const replies = vi.hoisted(() => ({ next: [] as (string | Error | Promise<string>)[], asked: [] as { mode: string; direction?: string }[] }));

vi.mock("@/audio/engine", () => ({
  AudioEngine: class {
    preload = async () => {};
    start = async () => {};
    setMix = (mix: MixState) => {
      engine.mix = mix;
    };
    setCast = (cast: Cast) => {
      engine.cast = cast;
    };
    setBars = () => {};
    effect = (effect: string) => {
      engine.effects.push(effect);
    };
    setStorm = (on: boolean) => {
      engine.storm = on;
    };
    render = async (_events: unknown, _header: unknown, _mix: unknown, cast: Cast) => {
      engine.rendered = cast;
      return new Uint8Array(44);
    };
    bpm = () => 70;
    nowBeat = () => engine.beat;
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
vi.mock("@/song/stream", async (original) => ({
  ...(await original<typeof import("@/song/stream")>()),
  composeStream: async function* (req: { mode: string; direction?: string }) {
    replies.asked.push(req);
    const reply = await replies.next.shift()!;
    if (typeof reply !== "string") throw reply;
    yield reply;
  },
}));

const recording = () => screen.getByText("Recording").hasAttribute("data-on");
const playSong = async () => {
  replies.next.push(promptExample);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /sad, lonely/ })));
};
/** Something typed into the one text field. */
const type = (text: string) => fireEvent.change(screen.getByRole("textbox", { name: /how it should feel/ }), { target: { value: text } });
const press = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
const bars = (from: number) =>
  `root = Song("Empty Rooms", 70, "A", "minor", 2, [], [\n  Chord("Am", ${from}, 1, 4),\n  Chord("F", ${from + 1}, 1, 4)\n])\n`;
/** The listener ends the song, the band writes its ending and plays it. */
const songEnds = async () => {
  replies.next.push(bars(3));
  await press("End song");
  await act(async () => {
    engine.playing = false;
    engine.ended?.();
  });
};

describe("SuitcaseApp", () => {
  beforeEach(() => {
    engine.playing = false;
    engine.beat = 0;
    engine.effects = [];
    engine.storm = false;
    useCurios.setState({ cat: "asleep", rainAsks: 0, storm: false, bolts: 0 });
    replies.next = [];
    replies.asked = [];
    localStorage.clear();
    useShelf.setState({ tapes: [] });
    openDialogs();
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
    type("happy");
    await press("New song");
    expect(recording()).toBe(false);
    expect(screen.getByRole("button", { name: "Play again" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/^The music model is unavailable right now\.$/);
  });

  it("says the song carries on when a new one is refused mid-song", async () => {
    await playSong();
    replies.next.push(Object.assign(new Error("The music model is unavailable right now."), { status: 502, code: "upstream" }));
    type("happy");
    await press("New song");
    expect(recording()).toBe(true);
    expect(screen.getByRole("status")).toHaveTextContent("The current take keeps playing.");
    expect(screen.getByRole("textbox")).toHaveValue("happy"); // ready to be tried again
  });

  it("goes on until the listener ends it, then offers to play it again or keep going", async () => {
    await playSong();
    expect(screen.queryByRole("button", { name: "Keep going" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
    replies.next.push(bars(3));
    await press("End song");
    expect(replies.asked.at(-1)).toMatchObject({ mode: "ending" });
    expect(screen.getByRole("status")).toHaveTextContent("Bringing it home");
    await press("Stop now");
    expect(engine.playing).toBe(false);
    expect(recording()).toBe(false);
    expect(screen.getByRole("button", { name: "Keep going" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play again" })).toBeInTheDocument();
  });

  it("says a finished song is playing again, not that it is being brought home", async () => {
    await playSong();
    await songEnds();
    await press("Play again");
    expect(engine.playing).toBe(true);
    expect(screen.getByRole("status")).toHaveTextContent(/^Playing it again$/);
    await act(async () => engine.ended?.());
    expect(screen.getByRole("status")).toHaveTextContent("That's the song.");
  });

  it("passes what you type mid-song on to the band instead of starting over", async () => {
    await playSong();
    expect(screen.getByRole("textbox")).toHaveValue("");
    replies.next.push(bars(2));
    type("now make it hopeful");
    await press("Tell the band");
    expect(replies.asked.filter((r) => r.mode === "new")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("now make it hopeful");
    expect(screen.getByRole("textbox")).toHaveValue("");
    engine.beat = 7;
    await act(() => new Promise((r) => setTimeout(r, 150)));
    expect(replies.asked.at(-1)).toMatchObject({ mode: "next", direction: "now make it hopeful" });
  });

  it("lets the cat answer a meow, without asking the band", async () => {
    await playSong();
    type("meow!");
    await press("Tell the band");
    expect(replies.asked.filter((r) => r.mode !== "new")).toHaveLength(0);
    expect(useCurios.getState().cat).toBe("meow");
    expect(engine.effects).toContain("meow");
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("brings the rain inside the studio when asked for it five times, until the song ends", async () => {
    await playSong();
    for (let i = 0; i < 5; i++) {
      replies.next.push(bars(2));
      type("make it rain");
      await press("Tell the band");
    }
    expect(useCurios.getState().storm).toBe(true);
    expect(engine.storm).toBe(true);
    await songEnds();
    expect(useCurios.getState().storm).toBe(false);
    expect(engine.storm).toBe(false);
  });

  it("wakes the cat when it is touched, and it hisses", async () => {
    await playSong();
    fireEvent.click(document.querySelector('[data-spot="cat"]')!);
    expect(useCurios.getState().cat).toBe("hiss");
    expect(engine.effects).toContain("hiss");
    expect(document.querySelector('[data-cat="hiss"]')).not.toBeNull();
  });

  it("prints what the AI writes as it wrote it, with the bars it is for", async () => {
    await playSong();
    expect(screen.getByText(/wrote bars 1–2/)).toBeInTheDocument();
    expect(screen.getByText(/Note\("piano", "B4", 8, 3, 2, 0\.75\)/)).toBeInTheDocument();
  });

  it("hands the band's instruments and who sits out to the sound, without asking the AI", async () => {
    await playSong();
    const asked = replies.asked.length;
    act(() => useBandStore.getState().setSound("violin"));
    expect(engine.cast!.piano).toBe("violin");
    act(() => useBandStore.getState().setOut("drums", true));
    expect(engine.mix!.out).toEqual(["drums"]);
    await act(() => new Promise((r) => setTimeout(r, 750)));
    expect(replies.asked).toHaveLength(asked);
  });

  it("lets the listener touch the players once there is a song, without asking the AI", async () => {
    const label = () => screen.queryByRole("button", { name: /^Change the drums player/ });
    expect(label()).toBeNull();
    openPopovers();
    await playSong();
    expect(label()).toBeInTheDocument();
    const asked = replies.asked.length;
    const drums = within(screen.getByRole("dialog", { name: "Drums" }));
    fireEvent.change(drums.getByRole("slider", { name: "Volume" }), { target: { value: "50" } });
    expect(engine.mix!.volumes.drums).toBe(0.5);
    fireEvent.click(drums.getByRole("switch"));
    expect(engine.mix!.out).toEqual(["drums"]);
    await act(() => new Promise((r) => setTimeout(r, 750)));
    expect(replies.asked).toHaveLength(asked);
  });

  it("follows the faders at once without asking the AI, until a new song starts", async () => {
    await playSong();
    const asked = replies.asked.length;
    const before = engine.mix!.tempoScale;
    fireEvent.keyDown(screen.getByRole("slider", { name: "tempo" }), { key: "End" });
    expect(engine.mix!.tempoScale).toBeCloseTo(Math.SQRT2);
    await act(() => new Promise((r) => setTimeout(r, 750))); // longer than a knob waits before asking
    expect(replies.asked).toHaveLength(asked);
    replies.next.push(promptExample);
    type("happy");
    await press("New song");
    expect(engine.mix!.tempoScale).toBeCloseTo(before);
  });

  it("parks the faders that have nothing to change in this song", async () => {
    const isParked = (name: string) => screen.getByRole("slider", { name }).getAttribute("aria-disabled") === "true";
    expect(isParked("density")).toBe(false);
    await playSong();
    expect(isParked("density")).toBe(true);
    expect(isParked("swing")).toBe(false);
  });

  it("stops talking about a refused song once you end the one that plays", async () => {
    await playSong();
    replies.next.push(Object.assign(new Error("The music model is unavailable right now."), { status: 502, code: "upstream" }), bars(3));
    type("happy");
    await press("New song");
    expect(screen.getByRole("status")).toHaveTextContent("unavailable");
    await press("End song");
    expect(screen.getByRole("status")).toHaveTextContent(/^Bringing it home/);
  });

  it("keeps the tape on the desk true: the tempo you hear, and the bars written so far", async () => {
    await playSong();
    expect(screen.getByText("A minor, 70 BPM, 2 bars")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("slider", { name: "tempo" }), { key: "End" });
    expect(screen.getByText(/^A minor, 99 BPM/)).toBeInTheDocument();
    replies.next.push(bars(3));
    await press("End song");
    expect(screen.getByText("A minor, 99 BPM, 4 bars")).toBeInTheDocument();
  });

  const shelf = () => within(screen.getByRole("dialog", { name: "The tape shelf" }));
  const titles = () => useShelf.getState().tapes.map((t) => tapeTitle(t.program));
  const reload = () => {
    cleanup();
    useShelf.setState({ tapes: [] });
    render(<SuitcaseApp />);
  };
  const playTape = async () => {
    await press("Tapes");
    await act(async () => fireEvent.click(shelf().getByRole("button", { name: "Play Empty Rooms" })));
  };

  it("keeps the song through a reload, and plays it without asking the AI again", async () => {
    await playSong();
    reload();
    const asked = replies.asked.length;
    await playTape();
    expect(engine.playing).toBe(true);
    expect(replies.asked).toHaveLength(asked);
    expect(screen.queryByRole("dialog", { name: "The tape shelf" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(/^On tape: “a sad, lonely melody that will make me sad”$/);
    expect(screen.getByRole("button", { name: "Stop now" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep going" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "End song" })).toBeNull();
    await press("Stop now");
    expect(engine.playing).toBe(false);
    expect(screen.getByRole("button", { name: "Play again" })).toBeInTheDocument();
    await press("Play again");
    expect(engine.playing).toBe(true);
    expect(screen.getByRole("button", { name: "Keep going" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Stop now" })).toBeInTheDocument();
  });

  it("saves the song by itself a moment after new bars arrive", async () => {
    await playSong();
    await act(() => new Promise((r) => setTimeout(r, 400)));
    expect(titles()).toEqual(["Empty Rooms"]);
  });

  it("saves when the page is put away", async () => {
    await playSong();
    act(() => useBandStore.getState().setSound("violin"));
    act(() => void window.dispatchEvent(new Event("pagehide")));
    expect(useShelf.getState().tapes[0].program).toContain('Player("violin")');
  });

  it("goes on with your own tape instead of making a second one", async () => {
    await playSong();
    reload();
    await playTape();
    replies.next.push(bars(3));
    engine.beat = 7;
    await press("Keep going");
    await songEnds();
    reload();
    expect(titles()).toEqual(["Empty Rooms"]);
    expect(tapeFacts(useShelf.getState().tapes[0].program)).not.toContain(" 2 bars");
  });

  it("doesn't change a tape by playing it", async () => {
    await playSong();
    reload();
    const before = JSON.stringify(useShelf.getState().tapes);
    await playTape();
    act(() => useBandStore.getState().setSound("violin"));
    reload();
    expect(JSON.stringify(useShelf.getState().tapes)).toBe(before);
  });

  it("keeps both songs when a new one is asked for", async () => {
    await playSong();
    replies.next.push(promptExample.replace("Empty Rooms", "Last Bus"));
    type("happy");
    await press("New song");
    reload();
    expect(titles()).toEqual(["Last Bus", "Empty Rooms"]);
  });

  it("leaves a song off the shelf once you erased it, even while it plays", async () => {
    await playSong();
    await act(() => new Promise((r) => setTimeout(r, 400)));
    await press("Tapes");
    fireEvent.click(shelf().getByRole("button", { name: "Erase Empty Rooms" }));
    reload();
    expect(titles()).toEqual([]);
  });

  it("offers the last song on the first screen", async () => {
    expect(screen.getByRole("button", { name: "a warm lo-fi evening" })).toBeInTheDocument();
    act(() => useShelf.getState().put({ ...tape(), id: "a", savedAt: 1 }));
    reload();
    expect(screen.queryByRole("button", { name: "a warm lo-fi evening" })).toBeNull();
    await press("Pick up “Empty Rooms”");
    expect(engine.playing).toBe(true);
    expect(replies.asked).toHaveLength(0);
  });

  it("takes the song home as audio or as MIDI, under its name, and keeps it on the shelf as it is", async () => {
    const saved: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
    Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL() {} });
    expect(screen.queryByRole("button", { name: "Take it home" })).toBeNull();
    await playSong();
    act(() => useBandStore.getState().setSound("violin"));
    await press("Take it home");
    expect(useShelf.getState().tapes[0].program).toContain('Player("violin")');
    await press("Audio file");
    expect(engine.rendered).toMatchObject({ piano: "violin" });
    await press("MIDI for Suno");
    expect(saved).toEqual(["suitcase-empty-rooms.wav", "suitcase-empty-rooms.mid"]);
  });

  it("makes a link to what is heard now, and keeps it with the tape", async () => {
    const post = vi.fn(async () => Response.json({ id: "link1" })) as unknown as Mock<typeof fetch>;
    vi.stubGlobal("fetch", post);
    await playSong();
    act(() => useBandStore.getState().setOut("drums", true));
    await press("Take it home");
    await press("Copy a link");
    expect(JSON.parse(post.mock.calls[0][1]!.body as string)).toMatchObject({ prompt: "a sad, lonely melody that will make me sad", desk: { out: ["drums"] } });
    expect(screen.getByRole("textbox", { name: "Link to this song" })).toHaveValue(`${location.origin}/t/link1`);
    expect(useShelf.getState().tapes[0].link!.id).toBe("link1");
  });

  it("reuses the same link when copying an erased song twice", async () => {
    const post = vi.fn(async () => Response.json({ id: "link1" })) as unknown as Mock<typeof fetch>;
    vi.stubGlobal("fetch", post);
    await playSong();
    await act(() => new Promise((r) => setTimeout(r, 400)));
    await press("Tapes");
    fireEvent.click(shelf().getByRole("button", { name: "Erase Empty Rooms" }));
    fireEvent.click(shelf().getByRole("button", { name: "Close" }));
    await press("Take it home");
    await press("Copy a link");
    await press("Copy a link");
    expect(post).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("textbox", { name: "Link to this song" })).toHaveValue(`${location.origin}/t/link1`);
  });

  it("announces when a mid-song direction adds one or two controls", async () => {
    await playSong();
    replies.next.push(bars(2).replace("[],", '[Knob("rain", "rain:+", 60)],'));
    type("make it rain");
    await press("Tell the band");
    expect(screen.getByRole("status")).toHaveTextContent("Heard: “make it rain”. Try the new knob.");

    replies.next.push(bars(2).replace("[],", '[Knob("storm", "rain:+", 80), Knob("vinyl", "crackle:+", 50)],'));
    type("stormy old record");
    await press("Tell the band");
    expect(screen.getByRole("status")).toHaveTextContent("Heard: “stormy old record”. Try the new controls.");
  });

  it("shows the band thinking a direction over, then shakes the studio when its knob lands", async () => {
    const shakes: (EffectTiming | number | undefined)[] = [];
    HTMLElement.prototype.animate = function (_frames: unknown, timing?: number | KeyframeAnimationOptions) {
      shakes.push(timing);
      return {} as Animation;
    } as HTMLElement["animate"];
    onTestFinished(() => void delete (HTMLElement.prototype as Partial<HTMLElement>).animate);
    const glass = screen.getByRole("main");
    await playSong();
    expect(glass).not.toHaveAttribute("data-thinking");

    let answer!: (text: string) => void;
    replies.next.push(new Promise((r) => (answer = r)));
    type("make it rain");
    await press("Tell the band");
    expect(screen.getByRole("status")).toHaveTextContent("The band is working on “make it rain”…");
    expect(glass).toHaveAttribute("data-thinking");
    expect(shakes).toEqual([]);

    await act(async () => answer(bars(2).replace("[],", '[Knob("rain", "rain:+", 60)],')));
    expect(glass).not.toHaveAttribute("data-thinking");
    expect(screen.getByRole("status")).toHaveTextContent("Heard: “make it rain”. Try the new knob.");
    expect(screen.getByRole("slider", { name: "rain" }).closest(".control")).toHaveAttribute("data-new");
    // The header, the glass and the desk shake as the knob hits; the sheets don't
    expect(shakes).toHaveLength(3);
    expect(shakes[0]).toMatchObject({ delay: 310 });
  });

  describe("opened from a link", () => {
    const open = (shared: SharedTape, id?: string) => {
      cleanup();
      render(<SuitcaseApp shared={{ id, tape: shared }} />);
    };

    it("says what the tape is and plays it when asked, without the AI", async () => {
      open(tape());
      expect(screen.getByRole("heading", { name: "Empty Rooms" })).toBeInTheDocument();
      expect(screen.getByText("Made from “a sad, lonely melody”")).toBeInTheDocument();
      expect(engine.playing).toBe(false);
      await press("Play the tape");
      expect(engine.playing).toBe(true);
      expect(replies.asked).toHaveLength(0);
      expect(screen.getByRole("status")).toHaveTextContent("On tape: “a sad, lonely melody”");
      expect(screen.queryByRole("button", { name: "Play the tape" })).toBeNull();
      expect(titles()).toEqual([]);
    });

    it("becomes a tape of your own once you carry it on", async () => {
      open(tape());
      await press("Play the tape");
      replies.next.push(bars(9));
      engine.beat = 31;
      await press("Keep going");
      expect(replies.asked).toMatchObject([{ mode: "next" }]);
      reload();
      expect(titles()).toEqual(["Empty Rooms"]);
    });

    it("says so when the tape can't be played", async () => {
      open({ ...tape(), program: "root = Song(" });
      await press("Play the tape");
      expect(screen.getByRole("alert")).toHaveTextContent("This tape is damaged and can't be played.");
      expect(engine.playing).toBe(false);
    });

    it("reuses its own link while unchanged, and mints one new link when the desk changes", async () => {
      let made = 0;
      const post = vi.fn(async () => Response.json({ id: `fresh${++made}` })) as unknown as Mock<typeof fetch>;
      vi.stubGlobal("fetch", post);
      open(tape(), "abc1234567");
      await press("Play the tape");
      await press("Take it home");
      await press("Copy a link");
      expect(post).toHaveBeenCalledTimes(0);
      expect(screen.getByRole("textbox", { name: "Link to this song" })).toHaveValue(`${location.origin}/t/abc1234567`);
      act(() => useBandStore.getState().setOut("drums", true));
      await press("Copy a link");
      await press("Copy a link");
      expect(post).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("textbox", { name: "Link to this song" })).toHaveValue(`${location.origin}/t/fresh1`);
    });
  });
});
