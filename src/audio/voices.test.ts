import type { BaseContext, ToneAudioNode } from "tone";
import { describe, expect, it } from "vitest";
import { SOUND_NAMES, type Sound } from "@/band/sounds";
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
    v.voice.play(needsSamples(sound) ? 60 : DRUM_MIDI.kick, 1, 0.5, 0.7);
    expect(v.triggered().length).toBeGreaterThan(0);
    for (const n of v.nodes) expect(n.options.context).toBe(context);
  });

  it.each(["drum kit", "brushes", "drum machine"] as const)("gives the %s a kick, a snare and a hat of their own", async (sound) => {
    const v = await voice(sound);
    const hits = [DRUM_MIDI.kick, DRUM_MIDI.snare, DRUM_MIDI.hat].map((midi) => {
      const before = new Set(v.triggered());
      v.voice.play(midi, 1, 0.1, 0.8);
      return v.triggered().filter((n) => !before.has(n)).length;
    });
    expect(hits.every((n) => n > 0)).toBe(true);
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
    const filters = rack().nodes.filter((n) => n.kind === "Filter").map((n) => n.options.frequency as number);
    expect(filters).toHaveLength(2);
    expect(Math.max(...filters)).toBeGreaterThan(2 * Math.min(...filters));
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
