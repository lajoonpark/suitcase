import type { BaseContext, ToneAudioNode } from "tone";
import { describe, expect, it } from "vitest";
import { SOUND_NAMES, type Sound } from "@/band/sounds";
import { DRUM_MIDI } from "@/music/expand";
import { fakeTone } from "@/test/fakeTone";
import { loadSamples, needsSamples, type ToneModule } from "./samples";
import { createVoice } from "./voices";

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

describe("loadSamples", () => {
  it("fails when a recording can't be fetched", async () => {
    const tone = fakeTone();
    tone.slow.add("violin");
    const loading = loadSamples(tone.module as unknown as ToneModule, "violin");
    tone.loads[0].fail();
    await expect(loading).rejects.toThrow();
  });
});
