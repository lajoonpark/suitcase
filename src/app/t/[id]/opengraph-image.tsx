import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { tapeTitle } from "@/tape/tape";
import { tapeBehind } from "./tape";

export const alt = "A cassette with the song's title on its label";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#1f1410";
const PAPER = "#f0dfc0";
const MUSTARD = "#e0a23a";
const OXBLOOD = "#5a2a27";
let caprasimo: Promise<Buffer> | undefined;

/** Smaller letters for longer titles. The longest are 80 characters. */
const lettersFor = (title: string) => (title.length <= 24 ? 60 : title.length <= 50 ? 38 : 30);

const Reel = () => (
  <svg width="104" height="104" viewBox="0 0 104 104">
    <circle cx="52" cy="52" r="46" fill={PAPER} stroke={INK} strokeWidth="8" />
    {[0, 60, 120].map((turn) => (
      <path key={turn} d="M52 12V28M52 76V92" stroke={INK} strokeWidth="9" transform={`rotate(${turn} 52 52)`} />
    ))}
    <circle cx="52" cy="52" r="15" fill={INK} />
  </svg>
);

/** What a link looks like where it is posted. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  let tape;
  try {
    tape = await tapeBehind((await params).id);
  } catch {
    return new Response(null, { status: 503 });
  }
  if (!tape) return new Response(null, { status: 404 });
  const title = tapeTitle(tape.program);
  const font = await (caprasimo ??= readFile(join(process.cwd(), "assets/Caprasimo-Regular.ttf")));

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 30, background: OXBLOOD, fontFamily: "Caprasimo", color: PAPER }}>
        <div style={{ width: 720, height: 430, display: "flex", flexDirection: "column", alignItems: "center", padding: "30px 34px 0", border: `10px solid ${INK}`, borderRadius: 30, background: MUSTARD, boxShadow: `16px 18px 0 ${INK}`, transform: "rotate(-2deg)" }}>
          <div style={{ width: "100%", height: 150, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 26px", border: `6px solid ${INK}`, borderRadius: 10, background: PAPER, color: INK, textAlign: "center", lineHeight: 1.08, fontSize: lettersFor(title), overflow: "hidden" }}>
            {title}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: 430, marginTop: 24, padding: "10px 22px", border: `8px solid ${INK}`, borderRadius: 70, background: "#6b4226" }}>
            <Reel />
            <Reel />
          </div>
          <div style={{ display: "flex", width: 470, height: 46, marginTop: "auto", border: `8px solid ${INK}`, borderBottom: "0", borderRadius: "16px 16px 0 0", background: "#c68a2c" }} />
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 24 }}>
          <span style={{ fontSize: 62, color: "#ffc65c" }}>Suitcase</span>
          <span style={{ fontSize: 34 }}>a band in your suitcase</span>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Caprasimo", data: font, style: "normal", weight: 400 }] },
  );
}
