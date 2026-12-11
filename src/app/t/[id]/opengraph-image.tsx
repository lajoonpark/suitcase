import { CASSETTE_SIZE, cassettePicture } from "@/app/cassettePicture";
import { tapeTitle } from "@/tape/tape";
import { tapeBehind } from "./tape";

export const alt = "A cassette with the song's title on its label";
export const size = CASSETTE_SIZE;
export const contentType = "image/png";

/** What a link looks like where it is posted. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  let tape;
  try {
    tape = await tapeBehind((await params).id);
  } catch {
    return new Response(null, { status: 503 });
  }
  if (!tape) return new Response(null, { status: 404 });
  return cassettePicture(tapeTitle(tape.program));
}
