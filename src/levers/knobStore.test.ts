import { beforeEach, describe, expect, it } from "vitest";
import { k } from "@/test/helpers";
import { MAX_CONTROLS, MAX_NEW_CONTROLS, useKnobStore } from "./knobStore";

describe("useKnobStore", () => {
  beforeEach(() => {
    useKnobStore.getState().setKnobs([k("loneliness", 40, "tempo:-"), { ...k("hope", 0, "brightness:+"), kind: "toggle" }]);
  });

  it("sets values by label, clamped to the control's range", () => {
    useKnobStore.getState().setValue("loneliness", 140);
    useKnobStore.getState().setValue("hope", 1);
    expect(useKnobStore.getState().knobs.map((x) => x.value)).toEqual([100, 1]);
    useKnobStore.getState().setValue("loneliness", -5);
    expect(useKnobStore.getState().knobs[0].value).toBe(0);
  });

  it("records when a control is grabbed", () => {
    const before = useKnobStore.getState().grabbedAt;
    useKnobStore.getState().grab("loneliness");
    expect(useKnobStore.getState().grabbedAt).toBeGreaterThan(before);
  });

  it("records when a control is released", () => {
    const before = useKnobStore.getState().lastReleaseAt;
    useKnobStore.getState().release("loneliness");
    expect(useKnobStore.getState().lastReleaseAt).toBeGreaterThan(before);
  });

  describe("addKnobs", () => {
    it("appends new controls marked added, taking at most two", () => {
      expect([MAX_CONTROLS, MAX_NEW_CONTROLS]).toEqual([5, 2]);
      useKnobStore.getState().addKnobs([k("rain", 60, "rain:+"), k("vinyl", 40, "crackle:+"), k("extra", 50, "space:+")]);
      const knobs = useKnobStore.getState().knobs;
      expect(knobs.map((x) => [x.label, !!x.added])).toEqual([
        ["loneliness", false],
        ["hope", false],
        ["rain", true],
        ["vinyl", true],
      ]);
    });

    it("replaces an existing control with the same label in different capitals in place", () => {
      const added = useKnobStore.getState().addKnobs([k("LONELINESS", 85, "tempo:-,space:+")]);
      expect(added).toEqual([]);
      const knobs = useKnobStore.getState().knobs;
      expect(knobs).toHaveLength(2);
      expect(knobs[0]).toMatchObject({ label: "loneliness", value: 85 });
      expect(knobs[0].levers).toHaveLength(2);
      expect(knobs[0].added).toBeFalsy();
    });

    it("keeps where a replaced control rests, unless it becomes another kind", () => {
      const rests = () => useKnobStore.getState().knobs[0].tempoRest;
      useKnobStore.getState().setKnobs([{ ...k("energy", 70, "tempo:+"), tempoRest: 70 }]);
      useKnobStore.getState().addKnobs([k("energy", 90, "tempo:+")]);
      expect(rests()).toBe(70);
      useKnobStore.getState().addKnobs([{ ...k("energy", 1, "tempo:+"), kind: "toggle" }]);
      expect(rests()).toBeUndefined();
    });

    it("caps control labels at 80 characters", () => {
      const long = "r".repeat(120);
      useKnobStore.getState().addKnobs([k(long, 60, "rain:+")]);
      expect(useKnobStore.getState().knobs.at(-1)!.label).toHaveLength(80);
    });

    it("drops the oldest added control when the desk is full, and never drops an opening one", () => {
      useKnobStore.getState().setKnobs([k("a", 50, "tempo:+"), k("b", 50, "space:+"), k("c", 50, "swing:+")]);
      useKnobStore.getState().addKnobs([k("rain", 60, "rain:+"), k("vinyl", 40, "crackle:+")]);
      useKnobStore.getState().addKnobs([k("thunder", 80, "loudness:+")]);
      expect(useKnobStore.getState().knobs.map((x) => x.label)).toEqual(["a", "b", "c", "vinyl", "thunder"]);

      useKnobStore.getState().setKnobs(["a", "b", "c", "d", "e"].map((n) => k(n, 50, "tempo:+")));
      useKnobStore.getState().addKnobs([k("rain", 60, "rain:+")]);
      expect(useKnobStore.getState().knobs.map((x) => x.label)).toEqual(["a", "b", "c", "d", "e"]);
    });
  });
});
