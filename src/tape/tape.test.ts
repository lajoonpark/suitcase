import { describe, expect, it } from "vitest";
import { tape } from "@/test/helpers";
import { MAX_PROGRAM_CHARS, newTapeId, sharedTapeSchema, tapeFacts, tapeTitle } from "./tape";

const refuses = (change: Record<string, unknown>) => !sharedTapeSchema.safeParse({ ...tape(), ...change }).success;

describe("sharedTapeSchema", () => {
  it("takes a tape as the app makes it", () => {
    expect(sharedTapeSchema.parse(tape())).toEqual(tape());
    expect(sharedTapeSchema.safeParse({ ...tape(), direction: "now hopeful" }).success).toBe(true);
    expect(sharedTapeSchema.safeParse({ ...tape(), desk: { ...tape().desk, added: ["rain"] } }).success).toBe(true);
    expect(sharedTapeSchema.safeParse({ ...tape(), desk: { ...tape().desk, tempoRests: [70, null] } }).success).toBe(true);
  });

  it("refuses what is not one", () => {
    expect(refuses({ prompt: undefined })).toBe(true);
    expect(refuses({ prompt: "" })).toBe(true);
    expect(refuses({ program: `root = Song(${"x".repeat(MAX_PROGRAM_CHARS)}` })).toBe(true);
    expect(refuses({ program: "<script>" })).toBe(true);
    expect(refuses({ byokKey: "sk-or-secret" })).toBe(true);
    const { desk } = tape();
    expect(refuses({ desk: { ...desk, trims: { ...desk.trims, tempo: 3 } } })).toBe(true);
    expect(refuses({ desk: { ...desk, volumes: { ...desk.volumes, drums: 9 } } })).toBe(true);
    expect(refuses({ desk: { ...desk, out: ["kazoo"] } })).toBe(true);
    expect(refuses({ desk: { ...desk, notes: { bass: "louder" } } })).toBe(true);
    expect(refuses({ desk: { ...desk, added: ["a", "b", "c", "d", "e", "f"] } })).toBe(true);
    expect(refuses({ desk: { ...desk, added: ["x".repeat(81)] } })).toBe(true);
    expect(refuses({ desk: { ...desk, tempoRests: [101] } })).toBe(true);
    expect(refuses({ desk: { ...desk, tempoRests: [1, 2, 3, 4, 5, 6] } })).toBe(true);
  });
});

describe("tapeTitle", () => {
  it("reads the title without the parser", () => {
    expect(tapeTitle(tape().program)).toBe("Empty Rooms");
    expect(tapeTitle('root = Song("He said \\"no\\"", 90')).toBe('He said "no"');
    expect(tapeTitle(`root = Song("${"a".repeat(200)}", 90`)).toHaveLength(80);
  });

  it("has a word for a song that has none", () => {
    expect(tapeTitle('root = Song(" ", 90')).toBe("Untitled");
    expect(tapeTitle("root = Song(")).toBe("Untitled");
    expect(tapeTitle('root = Song("\\q", 90')).toBe("Untitled");
  });
});

describe("tapeFacts", () => {
  it("says what the track sheet says", () => {
    expect(tapeFacts('root = Song("He said \\"no\\", 3", 92, "F#", "dorian", 24, [')).toBe("F# dorian, 92 BPM, 24 bars");
    expect(tapeFacts('root = Song("Midnight", 88, "D", "Harmonic-Minor", 16, [')).toBe("D Harmonic-Minor, 88 BPM, 16 bars");
    expect(tapeFacts(tape().program)).toMatch(/^A minor, \d+ BPM, 8 bars$/);
  });

  it("says nothing about a song it can't make out", () => {
    expect(tapeFacts('root = Song("x", fast')).toBe("");
  });
});

it("gives every tape an id of its own", () => {
  expect(new Set(Array.from({ length: 50 }, newTapeId)).size).toBe(50);
});
