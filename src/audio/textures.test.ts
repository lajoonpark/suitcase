import type { BaseContext, ToneAudioNode } from "tone";
import { describe, expect, it } from "vitest";
import { fakeTone } from "@/test/fakeTone";
import type { ToneModule } from "./samples";
import { createTextures } from "./textures";

function harness() {
  const fake = fakeTone();
  const context = {
    createBuffer(channels: number, length: number) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { getChannelData: (c: number) => data[c] };
    },
  } as unknown as BaseContext;
  const output = { kind: "bus" } as unknown as ToneAudioNode;
  const textures = createTextures(fake.module as unknown as ToneModule, context, output);
  const sources = () => fake.nodes.filter((n) => n.kind === "ToneBufferSource");
  const gainsIntoOutput = () => fake.nodes.filter((n) => n.kind === "Gain" && n.into === (output as unknown));
  return { fake, context, output, textures, sources, gainsIntoOutput };
}

describe("createTextures", () => {
  it("creates nothing while both layers are silent", () => {
    const h = harness();
    h.textures.set({ rain: 0, crackle: 0 }, 0.15);
    h.textures.stop();
    expect(h.fake.nodes).toHaveLength(0);
  });

  it("starts rain once when turned up, follows rain ** 1.5, and ramps down at 0", () => {
    const h = harness();
    h.textures.set({ rain: 0.5, crackle: 0 }, 0.15);
    const firstNodes = h.fake.nodes.length;
    expect(h.sources().length).toBeGreaterThan(0);
    expect(h.fake.nodes.every((n) => n.options.context === h.context)).toBe(true);
    const [rainGain] = h.gainsIntoOutput();
    const atHalf = rainGain.gain.value;
    expect(atHalf).toBeGreaterThan(0);

    h.textures.set({ rain: 1, crackle: 0 }, 0.15);
    expect(h.fake.nodes).toHaveLength(firstNodes);
    expect(rainGain.gain.value / atHalf).toBeCloseTo(1 / 0.5 ** 1.5, 4);

    h.textures.set({ rain: 0, crackle: 0 }, 0.15);
    expect(rainGain.gain.value).toBe(0);
  });

  it("starts crackle independently and silences both on stop()", () => {
    const h = harness();
    h.textures.set({ rain: 0, crackle: 0.8 }, 0);
    const afterCrackle = h.fake.nodes.length;
    expect(h.sources()).toHaveLength(1);
    expect(h.gainsIntoOutput()[0].gain.value).toBeGreaterThan(0);

    h.textures.set({ rain: 0.6, crackle: 0.8 }, 0.1);
    expect(h.fake.nodes.length).toBeGreaterThan(afterCrackle);
    expect(h.gainsIntoOutput()).toHaveLength(2);

    h.textures.stop();
    expect(h.gainsIntoOutput().every((g) => g.gain.value === 0)).toBe(true);
  });

  it("crossfades looped buffers seamlessly without a seam jump", () => {
    const buffers: Float32Array[][] = [];
    const fake = fakeTone();
    const context = {
      createBuffer(channels: number, length: number) {
        const data = Array.from({ length: channels }, () => new Float32Array(length));
        buffers.push(data);
        return { getChannelData: (c: number) => data[c] };
      },
    } as unknown as BaseContext;
    const output = { kind: "bus" } as unknown as ToneAudioNode;
    createTextures(fake.module as unknown as ToneModule, context, output).set({ rain: 1, crackle: 1 }, 0);
    // Pink (5 s), brown (5 s), crackle (4 s)
    expect(buffers.map((b) => b[0].length)).toEqual([44100 * 5, 44100 * 5, 44100 * 4]);
    // Brown noise is smooth everywhere, including across the loop wrap from last sample to sample 0.
    const brown = buffers[1][0];
    let maxStep = 0;
    for (let i = 1; i < brown.length; i++) maxStep = Math.max(maxStep, Math.abs(brown[i] - brown[i - 1]));
    const seamJump = Math.abs(brown[0] - brown[brown.length - 1]);
    expect(seamJump).toBeLessThanOrEqual(maxStep);
  });

  it("schedules a smooth fade-out for offline renders", () => {
    const h = harness();
    h.textures.set({ rain: 0.8, crackle: 0.5 }, 0);
    h.textures.fadeOut(8, 10);
    expect(h.gainsIntoOutput().map((g) => g.gain.ramps)).toEqual([[[0, 10]], [[0, 10]]]);
  });
});
