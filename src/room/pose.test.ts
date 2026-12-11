import { describe, expect, it } from "vitest";
import { ev } from "@/test/helpers";
import { USUAL_VOLUMES } from "@/music/types";
import { bandPose, meterLevels } from "./pose";

const SPB = 0.5; // 120 BPM

describe("bandPose", () => {
  it("is at rest when nothing has been played", () => {
    expect(bandPose([], 3, SPB)).toEqual({ bass: 0, guitar: 0, piano: 0, kick: 0, snare: 0, hat: 0, keys: [] });
  });

  it("jumps when a note lands, settles while it rings, and rests after it ends", () => {
    const notes = [ev("piano", 64, 4, 2)];
    expect(bandPose(notes, 3.99, SPB).piano).toBe(0);
    expect(bandPose(notes, 4, SPB).piano).toBeCloseTo(0.7);
    const later = bandPose(notes, 4.5, SPB).piano;
    expect(later).toBeGreaterThan(0);
    expect(later).toBeLessThan(0.7);
    expect(bandPose(notes, 7, SPB).piano).toBe(0);
  });

  it("holds down the piano keys that are sounding", () => {
    const notes = [ev("piano", 64, 4, 1), ev("piano", 67, 4, 2), ev("guitar", 55, 4, 4)];
    expect(bandPose(notes, 4.5, SPB).keys).toEqual([64, 67]);
    expect(bandPose(notes, 5.5, SPB).keys).toEqual([67]);
  });

  it("moves each drum on its own", () => {
    const pose = bandPose([ev("drums", 36, 0, 0.25), ev("drums", 42, 1, 0.25)], 1, SPB);
    expect(pose.hat).toBeCloseTo(0.7);
    expect(pose.kick).toBeLessThan(0.05);
    expect(pose.snare).toBe(0);
  });

  it("settles by the clock, not by the beat, so tempo doesn't change how a string rings", () => {
    const notes = [ev("guitar", 55, 0, 8)];
    const halfSecondAt120 = bandPose(notes, 1, 0.5).guitar;
    const halfSecondAt60 = bandPose(notes, 0.5, 1).guitar;
    expect(halfSecondAt120).toBeCloseTo(halfSecondAt60);
  });

  it("follows the loudest string when notes overlap", () => {
    const quiet = { ...ev("bass", 40, 0, 4), velocity: 0.2 };
    const loud = { ...ev("bass", 43, 0, 4), velocity: 0.9 };
    expect(bandPose([quiet, loud], 0, SPB).bass).toBeCloseTo(0.9);
  });
});

describe("meterLevels", () => {
  it("reads zero for instruments the song doesn't have", () => {
    const levels = meterLevels(bandPose([ev("piano", 64, 0)], 0, SPB), USUAL_VOLUMES);
    expect(levels).toMatchObject({ drums: 0, bass: 0, guitar: 0 });
    expect(levels.piano).toBeCloseTo(0.7);
  });

  it("follows each player's volume, up to full", () => {
    const pose = { bass: 0.6, guitar: 0.6, piano: 0.8, kick: 0, snare: 0, hat: 0, keys: [] };
    const levels = meterLevels(pose, { ...USUAL_VOLUMES, bass: 0.5, piano: 1.5 });
    expect(levels).toEqual({ bass: 0.3, guitar: 0.6, piano: 1, drums: 0 });
  });

  it("shows the loudest drum", () => {
    expect(meterLevels({ bass: 0, guitar: 0, piano: 0, kick: 0.2, snare: 0.9, hat: 0.4, keys: [] }, USUAL_VOLUMES).drums).toBe(0.9);
  });
});
