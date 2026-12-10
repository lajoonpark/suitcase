import { buildMessages, composeRequestSchema, type ComposeRequest } from "@/lang/prompt";
import { DEFAULT_MODEL, streamCompletion, UpstreamError, type Usage } from "@/server/openrouter";
import {
  checkAndConsume,
  freeTierOpen,
  getRedis,
  recordSpend,
  todayKey,
  visitorKeys,
  type QuotaKind,
} from "@/server/quota";

export const maxDuration = 60;

function json(status: number, body: Record<string, unknown>, setCookie?: string): Response {
  const headers = new Headers({ "cache-control": "no-store" });
  if (setCookie) headers.set("set-cookie", setCookie);
  return Response.json(body, { status, headers });
}

const FREE_TIER_CLOSED = {
  code: "free_tier_closed",
  message: "The free songs are used up for today. Paste your own OpenRouter key to keep going.",
};

type Gate = { ok: true; onUsage?: (u: Usage) => void } | { ok: false; response: Response };

/** Free-tier gate: daily spend cap, then the visitor's quota. Fails closed if Redis is down. */
async function freeTierGate(req: Request, request: ComposeRequest, setCookie?: string): Promise<Gate> {
  const redis = await getRedis();
  if (!redis) {
    // Without Redis there is no way to cap spend: only allow unlimited use in development.
    if (process.env.NODE_ENV === "production") return { ok: false, response: json(503, FREE_TIER_CLOSED, setCookie) };
    return { ok: true };
  }
  const today = todayKey();
  const kind: QuotaKind = request.mode === "new" ? "song" : "rewrite";
  try {
    if (!(await freeTierOpen(redis, today))) return { ok: false, response: json(503, FREE_TIER_CLOSED, setCookie) };
    const quota = await checkAndConsume(redis, visitorKeys(req), kind, today);
    if (!quota.ok) {
      const message =
        kind === "song"
          ? "You've used your free songs for today. Paste an OpenRouter key to keep going."
          : "You've used your free knob rewrites for today. Paste an OpenRouter key to keep going.";
      return { ok: false, response: json(429, { code: "quota", kind, message }, setCookie) };
    }
  } catch {
    return { ok: false, response: json(503, FREE_TIER_CLOSED, setCookie) };
  }
  return { ok: true, onUsage: (u) => void recordSpend(redis, today, u.costUsd).catch(() => undefined) };
}

/** Development only: print what the model wrote, to see why a song came out wrong. */
function printed(stream: ReadableStream<string>, mode: string): ReadableStream<string> {
  let text = "";
  return stream.pipeThrough(
    new TransformStream<string, string>({
      transform(chunk, controller) {
        text += chunk;
        controller.enqueue(chunk);
      },
      flush() {
        console.log(`[compose ${mode}]\n${text}`);
      },
    }),
  );
}

export async function POST(req: Request): Promise<Response> {
  const { setCookie } = visitorKeys(req);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { code: "bad_request", message: "Body must be JSON." }, setCookie);
  }
  const parsed = composeRequestSchema.safeParse(body);
  if (!parsed.success) return json(400, { code: "bad_request", message: "Invalid compose request." }, setCookie);
  const request = parsed.data;
  const byok = request.byokKey;

  let onUsage: ((u: Usage) => void) | undefined;
  if (!byok) {
    const gate = await freeTierGate(req, request, setCookie);
    if (!gate.ok) return gate.response;
    onUsage = gate.onUsage;
  }

  const apiKey = byok ?? process.env.OPENROUTER_API_KEY;
  if (!apiKey) return json(503, FREE_TIER_CLOSED, setCookie);

  let stream: ReadableStream<string>;
  try {
    stream = await streamCompletion({
      apiKey,
      model: process.env.SUITCASE_MODEL || DEFAULT_MODEL,
      messages: buildMessages(request),
      signal: req.signal,
      onUsage,
    });
  } catch (err) {
    const status = err instanceof UpstreamError ? err.status : 0;
    if (byok && (status === 401 || status === 403)) {
      return json(401, { code: "bad_key", message: "OpenRouter didn't accept that key." }, setCookie);
    }
    if (byok && status === 402) {
      const message = "Your OpenRouter key has no credits left. Add credits at openrouter.ai or paste another key.";
      return json(402, { code: "no_credits", message }, setCookie);
    }
    // The server key is out of credits: same as the free tier closing for the day.
    if (status === 402) return json(503, FREE_TIER_CLOSED, setCookie);
    return json(502, { code: "upstream", message: "The music model is unavailable right now." }, setCookie);
  }

  if (process.env.NODE_ENV === "development") stream = printed(stream, request.mode);

  const headers = new Headers({ "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  if (setCookie) headers.set("set-cookie", setCookie);
  return new Response(stream.pipeThrough(new TextEncoderStream()), { headers });
}
