import { describe, expect, it } from "vitest";
import { DEFAULT_CAST } from "@/band/sounds";
import { sadExample } from "@/lang/fixtures/sad";
import { parseProgram } from "@/lang/parse";
import { expandAll } from "@/music/expand";
import { barOf } from "@/music/pitch";
import { tape } from "@/test/helpers";
import { readTape } from "./read";

const read = (program: string) => readTape({ ...tape(), program });

describe("readTape", () => {
  it("gives back the whole song, bar by bar", () => {
    const p = parseProgram(sadExample, true);
    const open = read(sadExample)!;
    expect(open.header).toEqual(p.header);
    expect(open.knobs).toEqual(p.knobs);
    expect(open.cast).toEqual(DEFAULT_CAST);
    expect(open.events).toEqual(expandAll(p));
    expect([...open.written.keys()]).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(open.written.get(2)!.join()).toContain('Chord("');
  });

  it("can't play what has no header, or no music", () => {
    expect(read("root = Song(")).toBeNull();
    expect(read('root = Song("Empty Rooms", 70, "A", "minor", 8, [], [])')).toBeNull();
  });

  it("gives a chair its usual instrument when this version doesn't know the one on the tape", () => {
    const open = read(sadExample.replace("[", '[Player("kazoo"), Player("harp"), '))!;
    expect(open.cast).toEqual({ ...DEFAULT_CAST, guitar: "harp" });
    expect(open.events.length).toBeGreaterThan(0);
  });

  it("keeps a tampered tape within reason", () => {
    const open = read(`root = Song("${"long ".repeat(100)}", 99999999, "${"A".repeat(500)}", "minor", 1000000000, [], [\nNote("bass", "A2", 2, 1, 1),\nNote("bass", "A2", 900000000, 1, 1)\n])\n`)!;
    expect(open.header.title.length).toBeLessThanOrEqual(80);
    expect(open.header.key.length).toBeLessThan(20);
    expect(open.header.bpm).toBeLessThanOrEqual(300);
    expect(open.header.bars).toBe(2); // nothing is written after it
    expect(open.events).toHaveLength(1);
  });

  it("keeps no more chords in a bar than there are steps to strum on: writing down thousands at once would freeze the page", () => {
    const chords = (bar: number, count: number) => Array.from({ length: count }, (_, i) => `Chord("C5", ${bar}, ${1 + i / 400}, 1, false)`);
    const open = read(`root = Song("X", 120, "C", "major", 2, [], [\n${[...chords(1, 400), ...chords(2, 16)].join(",\n")}\n])\n`)!;
    const starts = (bar: number) => new Set(open.events.filter((e) => barOf(e.startBeat) === bar).map((e) => e.startBeat)).size;
    expect([starts(1), starts(2)]).toEqual([16, 16]);
    expect(open.written.get(1)).toHaveLength(16);
  });

  it("drops notes past the declared bars, and refuses a tape with nothing inside them", () => {
    expect(read('root = Song("X", 120, "C", "major", 2, [], [\nNote("piano", "C4", 5, 1, 1, 0.8)\n])\n')).toBeNull();
    const open = read('root = Song("X", 120, "C", "major", 2, [], [\nNote("piano", "C4", 1, 1, 1, 0.8),\nNote("piano", "E4", 5, 1, 1, 0.8)\n])\n')!;
    expect(open.header.bars).toBe(1);
    expect(open.events).toHaveLength(1);
  });

  it("remembers which controls were added mid-song, and still reads older tapes without that field", () => {
    const withAdded = readTape({ ...tape(), desk: { ...tape().desk, added: ["loneliness"] } })!;
    expect(withAdded.knobs.find((k) => k.label === "loneliness")?.added).toBe(true);
    expect(withAdded.knobs.find((k) => k.label !== "loneliness")?.added).toBeFalsy();
    const older = readTape(tape())!;
    expect(older.knobs.every((k) => !k.added)).toBe(true);
  });

  it("remembers where each control leaves the tempo alone, and plays older tapes at the speed they always had", () => {
    const rests = readTape({ ...tape(), desk: { ...tape().desk, tempoRests: [70, null] } })!.knobs.map((k) => k.tempoRest);
    expect(rests.slice(0, 2)).toEqual([70, undefined]);
    expect(readTape(tape())!.knobs.every((k) => k.tempoRest === undefined)).toBe(true);
  });
});
