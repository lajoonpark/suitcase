import { useShelf } from "./shelf";
import { fingerprint, toShared, type Tape } from "./tape";

/** Why there is no link, in words for the visitor. */
export class ShareError extends Error {}

const UNAVAILABLE = "Links aren't working right now. Save the audio instead.";

async function post(tape: Tape): Promise<string> {
  let answer: { id?: unknown; message?: unknown };
  try {
    const res = await fetch("/api/tapes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(toShared(tape)),
    });
    answer = await res.json();
  } catch {
    throw new ShareError(UNAVAILABLE);
  }
  if (typeof answer.id === "string") return answer.id;
  throw new ShareError(typeof answer.message === "string" ? answer.message : UNAVAILABLE);
}

/** A link to this song as it is now. The same song with the same desk gets the same link; a changed one gets a new one. */
export async function shareTape(tape: Tape): Promise<{ id: string; url: string }> {
  const of = fingerprint(tape);
  const kept = useShelf.getState().tapes.find((t) => t.id === tape.id)?.link ?? tape.link;
  const id = kept?.of === of ? kept.id : await post(tape);
  if (id !== kept?.id) {
    const { tapes, put } = useShelf.getState();
    const onShelf = tapes.find((t) => t.id === tape.id);
    if (onShelf) put({ ...onShelf, link: { id, of } });
  }
  return { id, url: `${location.origin}/t/${id}` };
}

/**
 * Gets a link to where the visitor wants it: the share sheet on a phone, the
 * clipboard elsewhere. "blocked" when the browser lets neither happen.
 */
export async function handOver(link: Promise<string>, title: string): Promise<"copied" | "shared" | "blocked"> {
  if (matchMedia("(pointer: coarse)").matches && navigator.share) {
    const url = await link;
    try {
      await navigator.share({ title: `“${title}” on Suitcase`, url });
    } catch (err) {
      return (err as Error).name === "AbortError" ? "shared" : "blocked"; // closing the sheet is an answer too
    }
    return "shared";
  }
  try {
    // Safari only lets a click copy, and forgets the click while the link is made. A promise of the text still counts.
    if (navigator.clipboard.write && typeof ClipboardItem !== "undefined") {
      const text = link.then((url) => new Blob([url], { type: "text/plain" }));
      text.catch(() => {}); // said below, from the link itself
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": text })]);
    } else await navigator.clipboard.writeText(await link);
    return "copied";
  } catch {
    await link; // no link at all: that is the news
    return "blocked";
  }
}
