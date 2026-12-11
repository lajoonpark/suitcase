import { readBody } from "@/server/body";
import { fromElsewhere } from "@/server/origin";
import { checkAndConsume, getRedis, todayKey, visitorKeys } from "@/server/quota";
import { saveTape, tapeStore } from "@/server/tapes";
import { sharedTapeSchema } from "@/tape/tape";

const MAX_BODY_BYTES = 250_000;

const REFUSALS = {
  bad_request: [400, "That song can't be shared."],
  elsewhere: [403, "Links can only be made in the studio."],
  too_long: [413, "This song is too long for a link. Save the audio instead."],
  quota: [429, "That's all the links for today."],
  unavailable: [503, "Links aren't working right now. Save the audio instead."],
} as const;

/** Keeps a tape for a year and answers with the id its link is made of. */
export async function POST(req: Request): Promise<Response> {
  const visitor = visitorKeys(req);
  const headers = new Headers({ "cache-control": "no-store" });
  const refuse = (code: keyof typeof REFUSALS) => {
    const [status, message] = REFUSALS[code];
    return Response.json({ code, message }, { status, headers });
  };
  if (fromElsewhere(req)) return refuse("elsewhere");
  if (visitor.setCookie) headers.set("set-cookie", visitor.setCookie);

  let body: unknown;
  try {
    const text = await readBody(req, MAX_BODY_BYTES);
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
