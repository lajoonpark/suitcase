import { beforeEach, describe, expect, it } from "vitest";
import { k } from "@/test/helpers";
import { useKnobStore } from "./knobStore";
import { NO_TRIMS } from "./levers";
import { useTrimStore } from "./trimStore";

const trims = () => useTrimStore.getState().trims;

describe("useTrimStore", () => {
  beforeEach(() => useTrimStore.getState().resetAll());

  it("keeps an adjustment when a knob is turned", () => {
    useKnobStore.getState().setKnobs([k("hope", 50, "tempo:+")]);
    useTrimStore.getState().setTrim("tempo", 0.4);
    useKnobStore.getState().setValue("hope", 90);
    expect(trims().tempo).toBe(0.4);
  });

  it("resets one or all", () => {
    useTrimStore.getState().setTrim("tempo", 0.4);
    useTrimStore.getState().setTrim("space", -1);
    useTrimStore.getState().resetTrim("tempo");
    expect(trims()).toEqual({ ...NO_TRIMS, space: -1 });
    useTrimStore.getState().resetAll();
    expect(trims()).toEqual(NO_TRIMS);
  });
});
