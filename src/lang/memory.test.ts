import { describe, expect, it } from "vitest";
import { songMemory } from "./memory";

const header = { title: "Empty Rooms", bpm: 62, key: "D", scale: "minor", bars: 2 };
const bar = (n: number, chords: string[], tune: string[]) => [
  ...(n % 2 ? [`DrumPattern(${n}, 2, "x...", "....", "x.x.")`] : []),
  ...chords.map((c, i) => `Chord("${c}", ${n}, ${1 + i * 2}, 2, true)`),
  `Note("bass", "D2", ${n}, 1, 4, 0.8)`,
  ...tune.map((p, i) => `Note("piano", "${p}", ${n}, ${1 + i}, 1, 0.7)`),
];
/** A song stuck on one loop. */
const written = (bars: number) =>
  new Map(
    Array.from({ length: bars }, (_, i) => i + 1).map((n) => [
      n,
      n % 2 ? bar(n, ["Dm", "Bbmaj7"], ["D5", "C5"]) : bar(n, ["Gm", "A7"], ["G4", "A4"]),
    ]),
  );
const full = (memory: string) => [...new Set([...memory.matchAll(/Note\("bass", "D2", (\d+),/g)].map((m) => Number(m[1])))];

describe("songMemory", () => {
  it("shows the last two bars in full where something new begins: what the model sees in full, it copies", () => {
    expect(full(songMemory(header, written(8), 9, 10))).toEqual([7, 8]);
  });

  it("shows the bars that the next ones go like, so they can come back note for note", () => {
    expect(full(songMemory(header, written(12), 13, 14))).toEqual([9, 10, 11, 12]);
    expect(full(songMemory(header, written(16), 17, 18))).toEqual([1, 2, 15, 16]);
    expect(songMemory(header, written(16), 17, 18)).toMatch(/to bring back:\nDrumPattern\(1, /);
  });

  it("brings the beat along that was on in those bars, even when it began earlier", () => {
    const bars = written(6);
    bars.set(1, ['DrumPattern(1, 4, "X...", "....", "xxxx")', ...bar(2, ["Dm"], [])]);
    bars.set(3, bar(4, ["Dm"], []));
    expect(songMemory(header, bars, 7, 8)).toMatch(/to bring back:\nDrumPattern\(1, 4, "X\.\.\."/);
  });

  it("leaves out bars that were never written", () => {
    const bars = written(12);
    bars.delete(9);
    bars.delete(10);
    expect(songMemory(header, bars, 13, 14)).not.toMatch(/bring back/);
  });

  it("looks back at the hook for an ending", () => {
    const memory = songMemory(header, written(12), 13, 14, true);
    expect(memory).toContain("The hook of the song:");
    expect(full(memory)).toEqual([1, 2, 11, 12]);
  });

  it("sums up the older bars as chords", () => {
    expect(songMemory(header, written(12), 13)).toContain("9 Dm Bbmaj7 | 10 Gm A7");
  });

  it("names the chords of the key that have had a rest where something new begins, but never pushes the sour diminished one", () => {
    expect(songMemory(header, written(8), 9)).toMatch(/had a rest: F, Am, C\n/);
    expect(songMemory(header, written(12), 13)).not.toMatch(/had a rest/);
    const bMinor = songMemory({ ...header, key: "B" }, new Map([[1, bar(1, ["Bm"], [])]]), 2);
    expect(bMinor).toMatch(/had a rest: D, Em, F#m, G, A\n/);
  });

  it("says nothing about the key when it doesn't know the scale", () => {
    expect(songMemory({ ...header, scale: "hirajoshi" }, written(8), 9)).not.toMatch(/had a rest/);
    expect(songMemory({ ...header, key: "H" }, written(8), 9)).not.toMatch(/had a rest/);
  });

  it("keeps the drum pattern that is still running, even when it began earlier", () => {
    const bars = written(6);
    bars.set(3, ['DrumPattern(3, 4, "X...", "....", "xxxx")', ...bar(4, ["Dm"], [])]);
    bars.set(5, bar(6, ["Dm"], []));
    expect(songMemory(header, bars, 7)).toContain('DrumPattern(3, 4, "X...", "....", "xxxx")');
  });
});
