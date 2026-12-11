import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Renderer } from "@openuidev/react-lang";
import { beforeEach, describe, expect, it } from "vitest";
import { useBandStore } from "@/band/bandStore";
import { castFrom } from "@/band/sounds";
import { useKnobStore } from "@/levers/knobStore";
import { promptExample } from "./fixtures/sad";
import { library } from "./library";
import { parseProgram } from "./parse";

describe("the band under the title", () => {
  it("names who plays, and follows a swap", () => {
    useBandStore.getState().setCast(castFrom(["violin", "harp"]));
    const source = 'root = Song("t", 90, "C", "major", 2, [Player("violin"), Player("harp"), Knob("hope", "tempo:+", 50)], [])\n';
    render(<Renderer library={library} response={source} isStreaming={false} />);
    expect(screen.getByRole("list", { name: "The band" })).toHaveTextContent("violin");
    expect(screen.getAllByRole("slider")).toHaveLength(1);
    act(() => useBandStore.getState().setSound("music box"));
    expect(screen.getByRole("list", { name: "The band" })).toHaveTextContent("music box");
    expect(screen.queryByText("violin")).toBeNull();
  });
});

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

  it("lets go when the button came up somewhere the knob never heard about", () => {
    const knob = screen.getByRole("slider", { name: "loneliness" });
    knob.setPointerCapture = () => {};
    fireEvent.pointerDown(knob, { pointerId: 1, buttons: 1, clientY: 100 });
    fireEvent.pointerMove(knob, { pointerId: 1, buttons: 1, clientY: 82 });
    expect(useKnobStore.getState().knobs[0].value).toBeCloseTo(50);
    const before = useKnobStore.getState().lastReleaseAt;
    // No pointerup: the cursor just comes back with nothing pressed.
    fireEvent.pointerMove(knob, { pointerId: 1, buttons: 0, clientY: 10 });
    expect(useKnobStore.getState().knobs[0].value).toBeCloseTo(50);
    expect(useKnobStore.getState().lastReleaseAt).toBeGreaterThan(before);
  });

  it("lets go when the browser takes the pointer away", () => {
    const knob = screen.getByRole("slider", { name: "loneliness" });
    knob.setPointerCapture = () => {};
    fireEvent.pointerDown(knob, { pointerId: 1, buttons: 1, clientY: 100 });
    fireEvent.lostPointerCapture(knob, { pointerId: 1 });
    fireEvent.pointerMove(knob, { pointerId: 1, buttons: 1, clientY: 10 });
    expect(useKnobStore.getState().knobs[0].value).toBe(40);
  });

  it("is only turned with the main button", () => {
    const knob = screen.getByRole("slider", { name: "loneliness" });
    knob.setPointerCapture = () => {};
    const before = useKnobStore.getState().grabbedAt;
    fireEvent.pointerDown(knob, { pointerId: 1, button: 2, buttons: 2, clientY: 100 });
    expect(useKnobStore.getState().grabbedAt).toBe(before);
  });

  it("flips a toggle and releases it", () => {
    fireEvent.click(screen.getByRole("switch", { name: "let it resolve hopefully" }));
    expect(useKnobStore.getState().knobs[1].value).toBe(1);
  });

  it("marks added controls with data-new and leaves opening controls alone", () => {
    const opening = screen.getByRole("slider", { name: "loneliness" }).closest(".control")!;
    expect(opening).not.toHaveAttribute("data-new");

    act(() => {
      useKnobStore.getState().addKnobs([
        { kind: "knob", label: "rain", value: 60, levers: [] },
        { kind: "toggle", label: "vinyl", value: 1, levers: [] },
      ]);
    });
    const grown =
      'root = Song("Empty Rooms", 70, "A", "minor", 2, [Player("upright piano"), Player("acoustic guitar"), Player("electric bass"), Player("drum kit"), Knob("loneliness", "tempo:-", 40), Toggle("let it resolve hopefully", "brightness:+", false), Knob("rain", "rain:+", 60), Toggle("vinyl", "crackle:+", true)], [])\n';
    render(<Renderer library={library} response={grown} isStreaming={false} />);
    expect(screen.getByRole("slider", { name: "rain" }).closest(".control")).toHaveAttribute("data-new");
    expect(screen.getByRole("switch", { name: "vinyl" }).closest(".control")).toHaveAttribute("data-new");
  });

  it("keeps a drag going on the same DOM node when a new control arrives or evicts an older one mid-drag", () => {
    cleanup();
    const startSource =
      'root = Song("Empty Rooms", 70, "A", "minor", 2, [Knob("loneliness", "tempo:-", 40), Knob("rain", "rain:+", 60), Knob("vinyl", "crackle:+", 30)], [])\n';
    const grownSource =
      'root = Song("Empty Rooms", 70, "A", "minor", 2, [Player("upright piano"), Player("acoustic guitar"), Player("electric bass"), Player("drum kit"), Knob("loneliness", "tempo:-", 40), Knob("vinyl", "crackle:+", 30), Knob("thunder", "loudness:+", 70)], [])\n';
    useKnobStore.getState().setKnobs(parseProgram(startSource, true).knobs);
    const view = render(<Renderer library={library} response={startSource} isStreaming={false} />);
    const knob = view.getByRole("slider", { name: "vinyl" });
    knob.setPointerCapture = () => {};
    fireEvent.pointerDown(knob, { pointerId: 1, clientY: 100 });

    view.rerender(<Renderer library={library} response={grownSource} isStreaming={false} />);

    expect(view.getByRole("slider", { name: "vinyl" })).toBe(knob);
    fireEvent.pointerMove(knob, { pointerId: 1, buttons: 1, clientY: 10 });
    expect(useKnobStore.getState().knobs.find((k) => k.label === "vinyl")!.value).toBeCloseTo(80);
  });
});
