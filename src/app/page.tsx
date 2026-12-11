import type { Metadata } from "next";
import { SuitcaseApp } from "./components/SuitcaseApp";

const title = "Suitcase: a band in your suitcase";
const description = "Type a feeling. A band makes it up as it plays, with knobs made for your song.";

export const metadata: Metadata = {
  openGraph: { title, description, siteName: "Suitcase", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

export default function Home() {
  return <SuitcaseApp />;
}
