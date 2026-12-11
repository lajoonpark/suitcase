import { expect, it } from "vitest";
import { encodeWav } from "./wav";

const text = (bytes: Uint8Array, from: number) => String.fromCharCode(...bytes.slice(from, from + 4));

it("writes a 16-bit WAV file, and holds what is too loud at the loudest", async () => {
  const bytes = await encodeWav([Float32Array.of(0, 1, -1, 2)], 44100);
  const view = new DataView(bytes.buffer);
  expect(bytes).toHaveLength(52);
  expect([text(bytes, 0), text(bytes, 8), text(bytes, 12), text(bytes, 36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
  expect(view.getUint32(4, true)).toBe(44);
  expect(view.getUint16(20, true)).toBe(1); // plain PCM
  expect(view.getUint16(22, true)).toBe(1);
  expect(view.getUint32(24, true)).toBe(44100);
  expect(view.getUint32(28, true)).toBe(88200);
  expect(view.getUint16(32, true)).toBe(2);
  expect(view.getUint16(34, true)).toBe(16);
  expect(view.getUint32(40, true)).toBe(8);
  expect([44, 46, 48, 50].map((at) => view.getInt16(at, true))).toEqual([0, 32767, -32768, 32767]);
});

it("takes turns between left and right", async () => {
  const view = new DataView((await encodeWav([Float32Array.of(1, 1), Float32Array.of(0, -1)], 8000)).buffer);
  expect([44, 46, 48, 50].map((at) => view.getInt16(at, true))).toEqual([32767, 0, 32767, -32768]);
  expect(view.getUint32(28, true)).toBe(32000);
});
