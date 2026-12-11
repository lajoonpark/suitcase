import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBandStore } from "@/band/bandStore";
import { USUAL_VOLUMES } from "@/music/types";
import { openPopovers } from "@/test/helpers";
import { Players } from "./Players";

const band = () => useBandStore.getState();
const onNote = vi.fn();
const label = (chair: string) => screen.getByRole("button", { name: new RegExp(`^Change the ${chair} player: `) });
const note = (heading: string) => within(screen.getByRole("dialog", { name: heading }));

beforeEach(() => {
  band().reset();
  band().load({ ...band(), volumes: USUAL_VOLUMES });
  onNote.mockClear();
  openPopovers();
  render(<Players onNote={onNote} />);
});

describe("Players", () => {
  it("has a label at the feet of each player, naming what they play", () => {
    expect(label("melody")).toHaveTextContent("upright piano");
    expect(label("chords")).toHaveAccessibleName("Change the chords player: acoustic guitar");
    expect(screen.getAllByRole("button", { name: /^Change the/ })).toHaveLength(4);
  });

  it("swaps an instrument without asking the AI", () => {
    const choices = note("Melody").getAllByRole("radio");
    expect(choices.map((c) => (c as HTMLInputElement).labels![0].textContent)).toEqual(["upright piano", "music box", "violin"]);
    fireEvent.click(note("Melody").getByRole("radio", { name: "violin" }));
    expect(band().cast.piano).toBe("violin");
    expect(label("melody")).toHaveTextContent("violin");
    expect(onNote).not.toHaveBeenCalled();
  });

  it("asks one player for more or less, and takes it back", () => {
    const button = (name: string) => note("Bass").getByRole("button", { name });
    fireEvent.click(button("Busier"));
    expect(band().notes).toEqual({ bass: "busier" });
    expect(button("Busier")).toHaveAttribute("aria-pressed", "true");
    expect(onNote).toHaveBeenCalledTimes(1);
    fireEvent.click(button("Simpler"));
    expect(band().notes).toEqual({ bass: "simpler" });
    fireEvent.click(button("Simpler"));
    expect(band().notes).toEqual({});
    expect(onNote).toHaveBeenCalledTimes(3);
  });

  it("rests a player and keeps their instrument for when they are back", () => {
    fireEvent.click(note("Drums").getByRole("radio", { name: "brushes" }));
    const rest = note("Drums").getByRole("switch", { name: "Sit this one out" });
    fireEvent.click(rest);
    expect(band().out).toEqual(["drums"]);
    expect(label("drums")).toHaveTextContent("sitting out");
    fireEvent.click(rest);
    expect(label("drums")).toHaveTextContent("brushes");
    expect(onNote).not.toHaveBeenCalled();
  });

  it("turns one player up or down, and a double-click puts them back at the usual volume", () => {
    const volume = note("Drums").getByRole("slider", { name: "Volume" });
    expect(volume).toHaveValue("100");
    fireEvent.change(volume, { target: { value: "130" } });
    expect(band().volumes).toEqual({ ...USUAL_VOLUMES, drums: 1.3 });
    expect(volume).toHaveAttribute("aria-valuetext", "130%");
    fireEvent.doubleClick(volume);
    expect(band().volumes).toEqual(USUAL_VOLUMES);
    expect(onNote).not.toHaveBeenCalled();
  });
});
