import type { BaseContext, ToneAudioNode } from "tone";
import { describe, expect, it } from "vitest";
import { chairOf, SOUND_NAMES, type Sound } from "@/band/sounds";
import { DRUM_MIDI } from "@/music/expand";
import { NEUTRAL_MIX } from "@/levers/levers";
import { INSTRUMENTS, USUAL_VOLUMES } from "@/music/types";
import { fakeTone, type FakeNode } from "@/test/fakeTone";
import { loadSamples, needsSamples, type ToneModule } from "./samples";
import { createRack, createVoice, soften } from "./voices";

const context = { name: "the song's own" } as unknown as BaseContext;
const output = {} as ToneAudioNode;

async function voice(sound: Sound) {
  const tone = fakeTone();
  const fakeModule = tone.module as unknown as ToneModule;
  const samples = needsSamples(sound) ? await loadSamples(fakeModule, sound) : null;
  const made = createVoice(fakeModule, context, sound, samples, output);
  return { ...tone, voice: made, triggered: () => tone.nodes.filter((n) => n.played.length > 0) };
}

describe("createVoice", () => {
  it.each(SOUND_NAMES)("plays a note on the %s, in the context it was given", async (sound) => {
    const v = await voice(sound);
    v.voice.play(chairOf(sound) === "drums" ? DRUM_MIDI.kick : 60, 1, 0.5, 0.7);
    expect(v.triggered().length).toBeGreaterThan(0);
    for (const n of v.nodes) expect(n.options.context).toBe(context);
  });

  it.each(["drum kit", "brushes", "drum machine"] as const)("gives the %s a kick, a snare and a hat of their own", async (sound) => {
    const v = await voice(sound);
    const hits = [DRUM_MIDI.kick, DRUM_MIDI.snare, DRUM_MIDI.hat].map((midi) => {
      const before = v.triggered().map((n) => n.played.length);
      v.voice.play(midi, 1, 0.1, 0.8);
      return JSON.stringify(v.triggered().flatMap((n, i) => n.played.slice(before[i] ?? 0).map(([pitch]) => [v.nodes.indexOf(n), pitch])));
    });
    expect(hits).not.toContain("[]");
    expect(new Set(hits).size).toBe(3);
  });

  it.each(["drum kit", "brushes"] as const)("never hits a drum of the %s twice with one recording, and takes others for hard hits", async (sound) => {
    const v = await voice(sound);
    const pitches = (velocity: number) => {
      const from = v.triggered()[0]?.played.length ?? 0;
      for (let i = 0; i < 6; i++) v.voice.play(DRUM_MIDI.snare, i, 0.1, velocity);
      return v.triggered()[0].played.slice(from).map(([pitch]) => pitch);
    };
    const [soft, hard] = [pitches(0.5), pitches(0.9)];
    for (const hits of [soft, hard]) {
      expect(new Set(hits).size).toBe(3);
      expect(hits.every((pitch, i) => pitch !== hits[i + 1])).toBe(true);
    }
    expect(soft.some((pitch) => hard.includes(pitch))).toBe(false);
  });

  it("plays at concert pitch", async () => {
    const v = await voice("violin");
    v.voice.play(69, 2, 0.5, 0.7);
    expect(v.triggered()[0].played[0]).toEqual([440, 0.5, 2, 0.7]);
  });

  it("skips a note the synth can't take instead of stopping the song", async () => {
    const v = await voice("synth bass");
    for (const n of v.nodes) n.refuses = true;
    expect(() => v.voice.play(40, 1, 0.5, 0.7)).not.toThrow();
  });
});

describe("createRack", () => {
  const rack = (volumes = USUAL_VOLUMES) => {
    const tone = fakeTone();
    return { ...tone, rack: createRack(tone.module as unknown as ToneModule, context, { ...NEUTRAL_MIX, volumes }) };
  };
  const fake = (node: unknown) => node as FakeNode;

  it("has a way in for each player, at the volume the listener gave them", () => {
    const r = rack({ ...USUAL_VOLUMES, drums: 1.5, bass: 0 });
    expect(new Set(INSTRUMENTS.map((chair) => r.rack.inputs[chair])).size).toBe(4);
    const gains = INSTRUMENTS.map((chair) => fake(r.rack.inputs[chair]).options.gain);
    expect(gains).toEqual([1, 1, 0, 2.25]); // half the slider sounds about half as loud
  });

  it("turns one player down without touching the others", () => {
    const r = rack();
    r.rack.setMix({ ...NEUTRAL_MIX, volumes: { ...USUAL_VOLUMES, drums: 0.5 } }, 0.15);
    expect(INSTRUMENTS.map((chair) => fake(r.rack.inputs[chair]).gain.value)).toEqual([1, 1, 1, 0.25]);
  });

  it("starts with a player silent who already sits out", () => {
    const tone = fakeTone();
    const made = createRack(tone.module as unknown as ToneModule, context, { ...NEUTRAL_MIX, out: ["bass"] });
    expect(fake(made.inputs.bass).options.gain).toBe(0);
  });

  it("leaves the drums more of their treble than the rest: cymbals have nothing else", () => {
    const tone = fakeTone();
    const dark = createRack(tone.module as unknown as ToneModule, context, { ...NEUTRAL_MIX, filterHz: 2000 });
    const cut = (chair: "piano" | "drums") => fake(dark.inputs[chair]).into!.into!.options.frequency as number;
    expect(cut("drums")).toBeGreaterThan(2 * cut("piano"));
  });

  it("stands the players apart, with the low end in the middle", () => {
    const r = rack();
    const [piano, guitar, bass, drums] = INSTRUMENTS.map((chair) => fake(r.rack.inputs[chair]).into!.options.pan as number);
    expect(piano * guitar).toBeLessThan(0);
    expect([bass, drums]).toEqual([0, 0]);
  });
});

describe("soften", () => {
  it("leaves ordinary sound alone, and bends what is too loud instead of letting it crackle", () => {
    expect([0, 0.3, -0.7].map(soften)).toEqual([0, 0.3, -0.7]);
    const loud = [0.8, 1, 1.5, 4].map(soften);
    expect(loud).toEqual(loud.toSorted((a, b) => a - b));
    expect(loud.at(-1)).toBeLessThanOrEqual(1);
    expect(soften(-4)).toBe(-soften(4));
  });
});

describe("loadSamples", () => {
  it("fails when a recording can't be fetched", async () => {
    const tone = fakeTone();
    tone.slow.add("violin");
    const loading = loadSamples(tone.module as unknown as ToneModule, "violin");
    tone.loads[0].fail();
    await expect(loading).rejects.toThrow();
  });
});
