import { breather } from "./breathe";

const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;
const SLICE_FRAMES = 65536;

/** A 16-bit WAV file. Every player and editor opens these. */
export async function encodeWav(channels: Float32Array[], sampleRate: number): Promise<Uint8Array> {
  const frames = channels[0].length;
  const frameBytes = channels.length * BYTES_PER_SAMPLE;
  const dataBytes = frames * frameBytes;
  const bytes = new Uint8Array(HEADER_BYTES + dataBytes);
  const view = new DataView(bytes.buffer);
  const text = (at: number, word: string) => bytes.set(new TextEncoder().encode(word), at);

  text(0, "RIFF");
  view.setUint32(4, HEADER_BYTES - 8 + dataBytes, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); // length of the format part
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * frameBytes, true);
  view.setUint16(32, frameBytes, true);
  view.setUint16(34, BYTES_PER_SAMPLE * 8, true);
  text(36, "data");
  view.setUint32(40, dataBytes, true);

  // Little-endian, as WAV wants it, like every device with a browser.
  const out = new Int16Array(bytes.buffer, HEADER_BYTES);
  const breathe = breather();
  for (let from = 0; from < frames; from += SLICE_FRAMES) {
    const to = Math.min(frames, from + SLICE_FRAMES);
    channels.forEach((samples, c) => {
      for (let i = from, at = from * channels.length + c; i < to; i++, at += channels.length) {
        const x = samples[i];
        out[at] = x >= 1 ? 32767 : x <= -1 ? -32768 : Math.round(x < 0 ? x * 32768 : x * 32767);
      }
    });
    await breathe();
  }
  return bytes;
}
