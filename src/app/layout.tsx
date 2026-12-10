import type { Metadata, Viewport } from "next";
import { Caprasimo, Karla, Patrick_Hand } from "next/font/google";
import "./globals.css";

const body = Karla({ variable: "--font-body", subsets: ["latin"] });
const hand = Patrick_Hand({ variable: "--font-hand", subsets: ["latin"], weight: "400" });
const display = Caprasimo({ variable: "--font-display", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: "Suitcase — a band in your suitcase",
  description: "Type a feeling. A band composes it live, notes falling onto the keys. Turn the knobs, then export MIDI for Suno.",
};

export const viewport: Viewport = { themeColor: "#3b241a" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${hand.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
