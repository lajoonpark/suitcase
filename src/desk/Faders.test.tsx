import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useKnobStore } from "@/levers/knobStore";
import { NO_TRIMS } from "@/levers/levers";
import { useTrimStore } from "@/levers/trimStore";
import { useCurios } from "@/room/curios";
import { k } from "@/test/helpers";
import { Faders } from "./Faders";

const fader = (name: string) => screen.getByRole("slider", { name });
const at = (name: string) => Number(fader(name).getAttribute("aria-valuenow"));
const trims = () => useTrimStore.getState().trims;

beforeEach(() => {
  useKnobStore.getState().setKnobs([]);
  useTrimStore.getState().resetAll();
});

describe("Faders", () => {
  it("moves by keyboard, and Delete puts it back where the knobs have it", () => {
    useKnobStore.getState().setKnobs([k("hope", 75, "tempo:+")]);
    render(<Faders parked={{}} />);
    expect(at("tempo")).toBe(75);
    fireEvent.keyDown(fader("tempo"), { key: "ArrowUp" });
    expect(at("tempo")).toBe(80);
    fireEvent.keyDown(fader("tempo"), { key: "Home" });
    expect(at("tempo")).toBe(0);
    fireEvent.keyDown(fader("tempo"), { key: "Delete" });
    expect(at("tempo")).toBe(75);
    expect(trims()).toEqual(NO_TRIMS);
  });

  it("is dragged by its cap without jumping, and a double-click puts it back", () => {
    render(<Faders parked={{}} />);
    const space = fader("space");
    space.setPointerCapture = vi.fn();
    // 34 px of cap leaves 100 px of travel; at rest the cap's middle is at 67.
    space.getBoundingClientRect = () => ({ top: 0, bottom: 134, height: 134 }) as DOMRect;
    fireEvent.pointerDown(space, { clientY: 75 }); // low on the cap
    expect(at("space")).toBe(50);
    fireEvent.pointerMove(space, { buttons: 1, clientY: 55 });
    expect(at("space")).toBe(70);
    fireEvent.pointerMove(space, { buttons: 1, clientY: -500 });
    expect(at("space")).toBe(100);
    fireEvent.pointerUp(space);
    fireEvent.pointerMove(space, { buttons: 1, clientY: 75 });
    expect(at("space")).toBe(100);
    fireEvent.doubleClick(space);
    expect(at("space")).toBe(50);
  });

  it("lets go when the release or the pointer itself was lost", () => {
    render(<Faders parked={{}} />);
    const space = fader("space");
    space.setPointerCapture = vi.fn();
    space.getBoundingClientRect = () => ({ top: 0, bottom: 134, height: 134 }) as DOMRect;
    fireEvent.pointerDown(space, { buttons: 1, clientY: 67 });
    fireEvent.pointerMove(space, { buttons: 1, clientY: 47 });
    expect(at("space")).toBe(70);
    fireEvent.pointerMove(space, { buttons: 0, clientY: 100 });
    expect(at("space")).toBe(70);
    expect(space).not.toHaveAttribute("data-dragging");

    fireEvent.pointerDown(space, { buttons: 1, clientY: 47 });
    fireEvent.lostPointerCapture(space);
    fireEvent.pointerMove(space, { buttons: 1, clientY: 100 });
    expect(at("space")).toBe(70);
  });

  it("goes straight to a press on the empty track", () => {
    render(<Faders parked={{}} />);
    const space = fader("space");
    space.setPointerCapture = vi.fn();
    space.getBoundingClientRect = () => ({ top: 0, bottom: 134, height: 134 }) as DOMRect;
    fireEvent.pointerDown(space, { clientY: 117 });
    expect(at("space")).toBe(0);
  });

  it("says why a parked fader does nothing, and ignores every input", () => {
    render(<Faders parked={{ swing: "No off-beat notes to swing" }} />);
    const swing = fader("swing");
    swing.setPointerCapture = vi.fn();
    swing.getBoundingClientRect = () => ({ top: 0, bottom: 134, height: 134 }) as DOMRect;
    expect(swing).toHaveAttribute("aria-disabled", "true");
    expect(swing).toHaveAccessibleDescription("No off-beat notes to swing");
    fireEvent.keyDown(swing, { key: "ArrowUp" });
    fireEvent.pointerDown(swing, { clientY: 20 });
    fireEvent.pointerMove(swing, { buttons: 1, clientY: 10 });
    expect(trims()).toEqual(NO_TRIMS);
    expect(fader("tempo")).not.toHaveAttribute("aria-disabled");
  });

  it("blows the fuse once when every fader is pushed to the top, and again only after one comes down", () => {
    render(<Faders parked={{}} />);
    const blown = () => useCurios.getState().fuse;
    const before = blown();
    for (const name of ["tempo", "loudness", "brightness", "space"]) fireEvent.keyDown(fader(name), { key: "End" });
    expect(blown()).toBe(before); // density is already at the top; swing isn't
    fireEvent.keyDown(fader("swing"), { key: "End" });
    expect(blown()).toBe(before + 1);
    fireEvent.keyDown(fader("swing"), { key: "ArrowDown" });
    fireEvent.keyDown(fader("swing"), { key: "End" });
    expect(blown()).toBe(before + 1);
    fireEvent.keyDown(fader("swing"), { key: "PageDown" });
    fireEvent.keyDown(fader("swing"), { key: "End" });
    expect(blown()).toBe(before + 2);
  });
});
