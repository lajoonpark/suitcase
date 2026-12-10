import { beforeEach, describe, expect, it } from "vitest";
import { k } from "@/test/helpers";
import { useKnobStore } from "./knobStore";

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
});
