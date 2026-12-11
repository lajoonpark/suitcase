import { describe, expect, it } from "vitest";
import { NEUTRAL_MIX, performed } from "@/levers/levers";
import { ev } from "@/test/helpers";
import { MAX_RENDER_SEC, renderPlan } from "./render";

const header = { title: "x", bpm: 120, key: "C", scale: "major", bars: 2 };
const starts = (plan: ReturnType<typeof renderPlan>) => plan.notes.map((n) => n.atSec);

describe("renderPlan", () => {
  it("puts every note at its second, in order, at the tempo the desk is set to", () => {
    const plan = renderPlan([ev("piano", 62, 4, 2), ev("piano", 60, 0)], header, { ...NEUTRAL_MIX, tempoScale: 2 });
    expect(starts(plan)).toEqual([0, 1]);
    expect(plan.notes[1].durationSec).toBe(0.5);
    expect(plan.seconds).toBe(1.5 + 4); // the last note, and time for it to ring out
    expect(plan.cut).toBe(false);
  });

  it("leaves out fillers and players who sit out", () => {
    const events = [{ ...ev("drums", 36, 0), filler: true }, ev("bass", 40, 1), ev("piano", 60, 2)];
    expect(renderPlan(events, header, { ...NEUTRAL_MIX, out: ["bass"] }).notes.map((n) => n.event.instrument)).toEqual(["piano"]);
  });

  it("swings as the band does", () => {
    const e = ev("piano", 60, 1.5);
    const mix = { ...NEUTRAL_MIX, swing: 0.5 };
    expect(starts(renderPlan([e], header, mix))).toEqual([performed(e, mix)!.startBeat / 2]);
    expect(starts(renderPlan([e], header, mix))[0]).toBeGreaterThan(0.75);
  });

  it("stops after ten minutes and says so", () => {
    const plan = renderPlan(Array.from({ length: 700 }, (_, i) => ev("piano", 60, i * 2)), header, NEUTRAL_MIX);
    expect(plan.seconds).toBe(MAX_RENDER_SEC);
    expect(plan.cut).toBe(true);
    expect(Math.max(...starts(plan))).toBeLessThan(MAX_RENDER_SEC);
  });
});
