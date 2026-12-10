import { render } from "@testing-library/react";
import { Renderer } from "@openuidev/react-lang";
import { describe, expect, it } from "vitest";
import { library } from "./library";
import { parseProgram } from "./parse";

const PITCHES = ["A4", "C5", "E5", "G4", "B4", "D5", "F4", "E4"];

function bigProgram(noteCount: number): string {
  const lines = [
    'root = Song("Load test", 100, "A", "minor", 100, [',
    '  Knob("tension", "tempo:+,loudness:+", 50)',
    "], [",
  ];
  for (let i = 0; i < noteCount; i++) {
    const bar = Math.floor(i / 4) + 1;
    const beat = (i % 4) + 1;
    const comma = i < noteCount - 1 ? "," : "";
    lines.push(`  Note("piano", "${PITCHES[i % PITCHES.length]}", ${bar}, ${beat}, 1, 0.7)${comma}`);
  }
  lines.push("])");
  return lines.join("\n") + "\n";
}

describe("render load (day-1 risk check)", () => {
  const text = bigProgram(400);

  it("parses all 400 notes", () => {
    expect(parseProgram(text, true).notes).toHaveLength(400);
  });

  it("renders a 400-note program in under 1000 ms", () => {
    const t0 = performance.now();
    const { getByText } = render(<Renderer library={library} response={text} isStreaming={false} />);
    const elapsed = performance.now() - t0;
    expect(getByText("Load test")).toBeInTheDocument();
    expect(elapsed).toBeLessThan(1000);
  });

  it("renders 40 growing streamed slices without throwing", () => {
    const { rerender } = render(<Renderer library={library} response="" isStreaming />);
    expect(() => {
      for (let i = 1; i <= 40; i++) {
        const slice = text.slice(0, Math.round((text.length * i) / 40));
        rerender(<Renderer library={library} response={slice} isStreaming={i < 40} />);
      }
    }).not.toThrow();
  });
});
