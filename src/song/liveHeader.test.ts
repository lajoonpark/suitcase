import { describe, expect, it } from "vitest";
import { NEUTRAL_MIX } from "@/levers/levers";
import { liveHeader } from "./liveHeader";

const header = { title: "Empty Rooms", bpm: 70, key: "A", scale: "minor", bars: 2 };

describe("liveHeader", () => {
  it("gives the tempo you hear and the bars there are so far", () => {
    expect(liveHeader(header, NEUTRAL_MIX)).toEqual({ bpm: 70, bars: 2 });
    expect(liveHeader(header, { ...NEUTRAL_MIX, tempoScale: Math.SQRT2 }).bpm).toBe(99);
    expect(liveHeader({ ...header, bars: 14 }, NEUTRAL_MIX).bars).toBe(14);
  });
});
