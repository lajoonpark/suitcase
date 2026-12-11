import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Baked } from "./Baked";
import { Layer } from "./Layer";

const pictures: { src: string; onload: (() => void) | null }[] = [];

function fakeImages() {
  pictures.length = 0;
  vi.stubGlobal(
    "Image",
    class {
      src = "";
      onload: (() => void) | null = null;
      constructor() {
        pictures.push(this);
      }
    },
  );
}

const art = (
  <Layer view="0 0 100 50">
    <Baked id="wobble">
      <path d="M1 2H3" fill="#c8523a" />
    </Baked>
  </Layer>
);

describe("Baked", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("swaps the live wobble for a picture of it once the picture is ready", () => {
    fakeImages();
    const { container } = render(art);
    expect(container.querySelector("g[filter]")).not.toBeNull();

    act(() => pictures[0].onload!());
    expect(container.querySelector("filter, g[filter]")).toBeNull();
    const image = container.querySelector("image")!;
    expect(image.getAttribute("href")).toBe(pictures[0].src);
    const svg = new DOMParser().parseFromString(decodeURIComponent(pictures[0].src.split(",")[1]), "image/svg+xml");
    expect(svg.querySelector("parsererror")).toBeNull();
    expect(svg.querySelector("g[filter='url(#wobble)'] path")!.getAttribute("d")).toBe("M1 2H3");
    expect(svg.querySelector("filter")!.id).toBe("wobble");
  });

  it("leaves room around the art, so lines at the edge are not cut", () => {
    fakeImages();
    const { container } = render(art);
    act(() => pictures[0].onload!());
    const image = container.querySelector("image")!;
    const box = ["x", "y", "width", "height"].map((k) => Number(image.getAttribute(k)));
    expect(box[0]).toBeLessThan(0);
    expect(box[1]).toBeLessThan(0);
    expect(box[0] + box[2]).toBeGreaterThan(100);
    expect(box[1] + box[3]).toBeGreaterThan(50);
    expect(decodeURIComponent(image.getAttribute("href")!)).toContain(`viewBox="${box.join(" ")}"`);
  });

  it("keeps the live drawing when the picture never loads", () => {
    fakeImages();
    const { container } = render(art);
    expect(container.querySelector("g[filter] path")).not.toBeNull();
    expect(container.querySelector("image")).toBeNull();
  });
});
