import { fireEvent, render, screen } from "@testing-library/react";
import { Renderer } from "@openuidev/react-lang";
import { beforeEach, describe, expect, it } from "vitest";
import { useKnobStore } from "@/levers/knobStore";
import { promptExample } from "./fixtures/sad";
import { library } from "./library";
import { parseProgram } from "./parse";

describe("live controls", () => {
  beforeEach(() => {
    useKnobStore.getState().setKnobs(parseProgram(promptExample, true).knobs);
    render(<Renderer library={library} response={promptExample} isStreaming={false} />);
  });

  it("renders the song header and one control per knob", () => {
    expect(screen.getByText("Empty Rooms")).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "loneliness" })).toHaveAttribute("aria-valuenow", "40");
    expect(screen.getByRole("switch", { name: "let it resolve hopefully" })).toHaveAttribute("aria-checked", "false");
  });

  it("turns a knob with the keyboard and releases on key up", () => {
    const knob = screen.getByRole("slider", { name: "loneliness" });
    const before = useKnobStore.getState().lastReleaseAt;
    fireEvent.keyDown(knob, { key: "ArrowUp" });
    expect(useKnobStore.getState().knobs[0].value).toBe(45);
    expect(knob).toHaveAttribute("aria-valuenow", "45");
    fireEvent.keyUp(knob, { key: "ArrowUp" });
    expect(useKnobStore.getState().lastReleaseAt).toBeGreaterThan(before);
  });

  it("grabs a knob when the pointer goes down on it", () => {
    const knob = screen.getByRole("slider", { name: "loneliness" });
    const before = useKnobStore.getState().grabbedAt;
    knob.setPointerCapture = () => {};
    fireEvent.pointerDown(knob, { pointerId: 1, clientY: 100 });
    expect(useKnobStore.getState().grabbedAt).toBeGreaterThan(before);
  });

  it("flips a toggle and releases it", () => {
    fireEvent.click(screen.getByRole("switch", { name: "let it resolve hopefully" }));
    expect(useKnobStore.getState().knobs[1].value).toBe(1);
  });
});
