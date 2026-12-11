import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SuitcaseApp } from "@/app/components/SuitcaseApp";
import styles from "@/app/components/suitcase.module.css";
import { tapeTitle } from "@/tape/tape";
import { tapeBehind } from "./tape";

/** The link's picture needs a full address, and that is wherever this page was opened. */
async function origin(): Promise<URL | undefined> {
  const sent = await headers();
  const host = sent.get("x-forwarded-host") ?? sent.get("host");
  const proto = sent.get("x-forwarded-proto")?.split(",")[0] ?? (host?.startsWith("localhost") || host?.startsWith("127.") ? "http" : "https");
  const address = `${proto}://${host}`;
  return URL.canParse(address) ? new URL(address) : undefined;
}

export async function generateMetadata({ params }: PageProps<"/t/[id]">): Promise<Metadata> {
  const tape = await tapeBehind((await params).id);
  if (!tape) return { title: "Suitcase" };
  const title = `“${tapeTitle(tape.program)}” on Suitcase`;
  const description = "Press play: a band in your suitcase plays it, and you can carry it on.";
  return {
    metadataBase: await origin(),
    title,
    description,
    robots: { index: false }, // a link is for the people it was sent to
    openGraph: { title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

async function Tape({ params }: Pick<PageProps<"/t/[id]">, "params">) {
  const tape = await tapeBehind((await params).id);
  if (!tape) notFound();
  return <SuitcaseApp shared={{ tape }} />;
}

export default function TapePage({ params }: PageProps<"/t/[id]">) {
  return (
    <Suspense fallback={<div className={styles.app} />}>
      <Tape params={params} />
    </Suspense>
  );
}
