import { checkAndConsume, getRedis, todayKey, visitorKeys } from "@/server/quota";
import { saveTape, tapeStore } from "@/server/tapes";
import { sharedTapeSchema } from "@/tape/tape";

const MAX_BODY_BYTES = 250_000;

const REFUSALS = {
  bad_request: [400, "That song can't be shared."],
  too_long: [413, "This song is too long for a link. Save the audio instead."],
  quota: [429, "That's all the links for today."],
  unavailable: [503, "Links aren't working right now. Save the audio instead."],
} as const;

/** The body as text, or null once it turns out to be longer than any tape. */
async function readBody(req: Request): Promise<string | null> {
  if (Number(req.headers.get("content-length")) > MAX_BODY_BYTES) return null;
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  const reader = req.body?.getReader();
  for (let part = await reader?.read(); part?.value; part = await reader!.read()) {
    bytes += part.value.byteLength;
    if (bytes > MAX_BODY_BYTES) {
      void reader!.cancel();
      return null;
    }
    text += decoder.decode(part.value, { stream: true });
  }
  return text + decoder.decode();
}

/** Keeps a tape for a year and answers with the id its link is made of. */
export async function POST(req: Request): Promise<Response> {
  const visitor = visitorKeys(req);
  const headers = new Headers({ "cache-control": "no-store" });
  if (visitor.setCookie) headers.set("set-cookie", visitor.setCookie);
  const refuse = (code: keyof typeof REFUSALS) => {
    const [status, message] = REFUSALS[code];
    return Response.json({ code, message }, { status, headers });
  };

  let body: unknown;
  try {
    const text = await readBody(req);
    if (text === null) return refuse("too_long");
    body = JSON.parse(text);
  } catch {
    return refuse("bad_request");
  }
  const parsed = sharedTapeSchema.safeParse(body);
  if (!parsed.success) {
    const tooLong = parsed.error.issues.some((i) => i.path[0] === "program" && i.code === "too_big");
    return refuse(tooLong ? "too_long" : "bad_request");
  }

  try {
    const [store, redis] = [await tapeStore(), await getRedis()];
    if (!store) return refuse("unavailable");
    if (redis && !(await checkAndConsume(redis, visitor, "tape", todayKey())).ok) return refuse("quota");
    return Response.json({ id: await saveTape(store, parsed.data) }, { headers });
  } catch {
    return refuse("unavailable");
  }
}
