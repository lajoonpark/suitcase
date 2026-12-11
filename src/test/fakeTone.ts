/**
 * Stand-ins for the Tone.js nodes the band is built from. Each remembers what it
 * was made with and every note it was asked to play. Recordings load when the
 * test says so.
 */
export interface FakeNode {
  kind: string;
  options: Record<string, unknown>;
  /** The arguments of each triggerAttackRelease. */
  played: unknown[][];
  releases: number;
  gain: { value: number; ramps: [number, number][] };
  /** What it plays into. */
  into?: FakeNode;
  /** Set to have the next triggers throw, as Tone does for a start time it can't use. */
  refuses?: boolean;
}

interface Load {
  baseUrl: string;
  finish(): void;
  fail(): void;
}

export function fakeTone() {
  const nodes: FakeNode[] = [];
  const loads: Load[] = [];
  const renders: { seconds: number; usedClock: boolean }[] = [];
  /** Folders whose recordings wait for the test. Others are there at once. */
  const slow = new Set<string>();

  const node = (kind: string) =>
    class implements FakeNode {
      kind = kind;
      options: Record<string, unknown>;
      played: unknown[][] = [];
      releases = 0;
      into?: FakeNode;
      refuses?: boolean;
      volume = { value: 0, rampTo() {} };
      frequency = { value: 0, rampTo() {} };
      wet = { rampTo() {} };
      gain = {
        value: 1,
        ramps: [] as [number, number][],
        rampTo(value: number) {
          this.value = value;
        },
        setValueAtTime(value: number) {
          this.value = value;
        },
        linearRampToValueAtTime(value: number, endTime: number) {
          this.ramps.push([value, endTime]);
        },
      };
      ready = Promise.resolve();
      constructor(options?: unknown) {
        this.options = (typeof options === "object" && options !== null ? options : {}) as Record<string, unknown>;
        nodes.push(this);
      }
      chain = () => this;
      fan = () => this;
      connect = (next: FakeNode) => {
        this.into = next;
        return this;
      };
      start = () => this;
      stop = () => this;
      releaseAll = () => void this.releases++;
      triggerRelease = () => void this.releases++;
      triggerAttackRelease = (...args: unknown[]) => {
        if (this.refuses) throw new Error("Start time must be strictly greater than previous start time");
        this.played.push(args);
      };
    };

  class ToneAudioBuffers {
    constructor(private options: { urls: Record<string, string>; baseUrl: string; onload(): void; onerror(e: Error): void }) {
      const load = { baseUrl: options.baseUrl, finish: () => options.onload(), fail: () => options.onerror(new Error("404")) };
      loads.push(load);
      if (![...slow].some((folder) => options.baseUrl.includes(`/${folder}/`))) queueMicrotask(load.finish);
    }
    get = (note: string) => ({ buffer: `${this.options.baseUrl}${this.options.urls[note]}` });
  }

  /** Renders silence, and remembers how much of it. */
  class OfflineContext {
    destination = {};
    usedClock = false;
    constructor(
      public channels: number,
      public seconds: number,
      public rate: number,
    ) {
      renders.push(this);
    }
    createBuffer = (channels: number, length: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { getChannelData: (c: number) => data[c] };
    };
    rawContext = { startRendering: async () => this.createBuffer(this.channels, Math.ceil(this.seconds * this.rate)) };
    render = async () => {
      this.usedClock = true;
      return { get: () => this.createBuffer(this.channels, Math.ceil(this.seconds * this.rate)) };
    };
  }

  class ToneAudioBuffer {
    constructor(public buffer: unknown) {}
  }

  const kinds = ["ToneBufferSource", "Volume", "Limiter", "Reverb", "Filter", "Gain", "Panner", "WaveShaper", "Sampler", "MembraneSynth", "NoiseSynth", "MetalSynth", "PolySynth", "FMSynth", "MonoSynth", "Synth"];
  return {
    nodes,
    loads,
    renders,
    slow,
    module: { ...Object.fromEntries(kinds.map((k) => [k, node(k)])), ToneAudioBuffers, ToneAudioBuffer, OfflineContext } as Record<string, unknown>,
  };
}
