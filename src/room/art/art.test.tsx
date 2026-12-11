import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { chairOf, SOUND_NAMES } from "@/band/sounds";
import { PIANO_HIGH, PIANO_LOW } from "./Piano";
import { ART } from ".";

const PARTS = {
  piano: ["piano-body", "piano-strings", "piano-keys"],
  guitar: ["guitar-body", "guitar-strings"],
  bass: ["bass-body", "bass-strings"],
  drums: ["kick", "snare", "hat"],
};

const drawn = (sound: (typeof SOUND_NAMES)[number]) => {
  const { Art } = ART[sound];
  return render(<Art />).container;
};

describe("the instruments' drawings", () => {
  it("are all different", () => {
    expect(new Set(SOUND_NAMES.map((s) => drawn(s).innerHTML)).size).toBe(SOUND_NAMES.length);
  });

  it.each(SOUND_NAMES)("%s has moving parts, and only ones its chair can move", (sound) => {
    const parts = [...drawn(sound).querySelectorAll<HTMLElement>("[data-part]")].map((n) => n.dataset.part!);
    expect(parts.length).toBeGreaterThan(0);
    expect(PARTS[chairOf(sound)]).toEqual(expect.arrayContaining(parts));
    if (chairOf(sound) === "drums") expect(parts.sort()).toEqual(["hat", "kick", "snare"]);
  });

  it.each(SOUND_NAMES)("%s draws each of its strings", (sound) => {
    const lines = drawn(sound).querySelectorAll('[data-part$="-strings"] > path');
    expect(lines).toHaveLength(ART[sound].strings?.length ?? 0);
  });

  it.each(SOUND_NAMES)("%s has all of the melody's keys, or none", (sound) => {
    const keys = [...drawn(sound).querySelectorAll<HTMLElement>("[data-key]")].map((n) => Number(n.dataset.key)).sort((a, b) => a - b);
    if (keys.length) expect(keys).toEqual(Array.from({ length: PIANO_HIGH - PIANO_LOW + 1 }, (_, i) => PIANO_LOW + i));
  });

  it("never share a hand-cut edge by name", () => {
    const ids = SOUND_NAMES.flatMap((s) => [...drawn(s).querySelectorAll("filter")].map((f) => f.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});
