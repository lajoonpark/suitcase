import { useEffect, useRef, useState, type ReactNode } from "react";
import { Rough } from "./ink";

interface Picture {
  href: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Space around the art, in its own units, for outlines that lean past the edge. */
const MARGIN = 20;

/**
 * Rough art turned into a picture of itself. Under a sheet that redraws every frame
 * (strings, keys) the browser would otherwise work the wobble out again each time.
 */
export function Baked({ id, children }: { id: string; children: ReactNode }) {
  const art = useRef<SVGGElement>(null);
  const [picture, setPicture] = useState<Picture | null>(null);

  useEffect(() => {
    const g = art.current;
    if (!g) return;
    const [left, top, w, h] = g.ownerSVGElement!.getAttribute("viewBox")!.split(" ").map(Number);
    const [x, y, width, height] = [left - MARGIN, top - MARGIN, w + MARGIN * 2, h + MARGIN * 2];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}" width="${width}" height="${height}">${new XMLSerializer().serializeToString(g)}</svg>`;
    const href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    // Swap only once it has loaded, so the instrument never blinks.
    const image = new Image();
    image.onload = () => setPicture({ href, x, y, width, height });
    image.src = href;
    return () => {
      image.onload = null;
    };
  }, []);

  if (picture) return <image {...picture} />;
  return (
    <g ref={art}>
      <Rough id={id}>{children}</Rough>
    </g>
  );
}
