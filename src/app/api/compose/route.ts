import { buildMessages, composeRequestSchema } from "@/lang/prompt";
import { readBody } from "@/server/body";
import { UpstreamError, type StreamCompletionOptions, type Usage } from "@/server/llm";
import * as nebius from "@/server/nebius";
import * as openrouter from "@/server/openrouter";
import { fromElsewhere } from "@/server/origin";
import {
  addSpend,
  checkAndConsume,
  getRedis,
  reserveSpend,
  todayKey,
  TYPICAL_COST_USD,
  visitorKeys,
} from "@/server/quota";

export const maxDuration = 60;

/** The longest request that fits the schema is well under this, in any alphabet. */
const MAX_BODY_BYTES = 100_000;

function json(status: number, body: Record<string, unknown>, setCookie?: string): Response {
  const headers = new Headers({ "cache-control": "no-store" });
  if (setCookie) headers.set("set-cookie", setCookie);
  return Response.json(body, { status, headers });
}

const CLOSED = { code: "closed", message: "The studio is closed for today. Come back tomorrow." };

type Gate = { ok: true; settle?: (costUsd: number) => void } | { ok: false; response: Response };

/**
 * The gate: the visitor's quota, then the daily spend cap. Fails closed if
 * Redis is down. The usual cost is set aside here; `settle` puts the real one in its place.
 */
async function gateFor(req: Request, setCookie?: string): Promise<Gate> {
  const redis = await getRedis();
  if (!redis) {
    // Without Redis there is no way to cap spend: only allow unlimited use in development.
    if (process.env.NODE_ENV === "production") return { ok: false, response: json(503, CLOSED, setCookie) };
    return { ok: true };
  }
  const today = todayKey();
  try {
    const quota = await checkAndConsume(redis, visitorKeys(req), "request", today);
    if (!quota.ok) {
      const message = "That's all your music for today. Come back tomorrow for more.";
      return { ok: false, response: json(429, { code: "quota", message }, setCookie) };
    }
    if (!(await reserveSpend(redis, today))) return { ok: false, response: json(503, CLOSED, setCookie) };
  } catch {
    return { ok: false, response: json(503, CLOSED, setCookie) };
  }
  return { ok: true, settle: (costUsd) => void addSpend(redis, today, costUsd - TYPICAL_COST_USD).catch(() => undefined) };
}

interface Host {
  name: string;
  apiKey: string;
  model: string;
  stream: (opts: StreamCompletionOptions) => Promise<ReadableStream<string>>;
}

/** Nebius first, OpenRouter if Nebius turns the request down: each only when its key is set. */
function hosts(): Host[] {
  const list: Host[] = [];
  const { NEBIUS_API_KEY, NEBIUS_MODEL, OPENROUTER_API_KEY, SUITCASE_MODEL } = process.env;
  if (NEBIUS_API_KEY) {
    list.push({ name: "Nebius", apiKey: NEBIUS_API_KEY, model: NEBIUS_MODEL || nebius.NEBIUS_DEFAULT_MODEL, stream: nebius.streamCompletion });
  }
  if (OPENROUTER_API_KEY) {
    list.push({ name: "OpenRouter", apiKey: OPENROUTER_API_KEY, model: SUITCASE_MODEL || openrouter.DEFAULT_MODEL, stream: openrouter.streamCompletion });
  }
  return list;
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
  if (fromElsewhere(req)) return json(403, { code: "bad_request", message: "The band only plays in the studio." });
  const { setCookie } = visitorKeys(req);
  let body: unknown;
  try {
    const text = await readBody(req, MAX_BODY_BYTES);
    if (text === null) return json(413, { code: "bad_request", message: "Invalid compose request." }, setCookie);
    body = JSON.parse(text);
  } catch {
    return json(400, { code: "bad_request", message: "Body must be JSON." }, setCookie);
  }
  const parsed = composeRequestSchema.safeParse(body);
  if (!parsed.success) return json(400, { code: "bad_request", message: "Invalid compose request." }, setCookie);
  const request = parsed.data;

  const gate = await gateFor(req, setCookie);
  if (!gate.ok) return gate.response;
  const { settle } = gate;

  const upstream = hosts();
  if (upstream.length === 0) return json(503, CLOSED, setCookie);

  let stream: ReadableStream<string> | undefined;
  let lastErr: unknown;
  let turnedDown = true; // every host said no before it began: nothing was spent
  for (const host of upstream) {
    try {
      stream = await host.stream({
        apiKey: host.apiKey,
        model: host.model,
        messages: buildMessages(request),
        signal: req.signal,
        onUsage: (u: Usage) => settle?.(u.costUsd),
      });
      break;
    } catch (err) {
      lastErr = err;
      if (!(err instanceof UpstreamError)) turnedDown = false;
      // Only the status or the error's kind: a message from fetch could carry request details.
      console.warn(`[compose] ${host.name} failed: ${err instanceof UpstreamError ? err.status : (err as Error)?.name}`);
      if (req.signal.aborted) break; // the visitor left: don't ask the next host
    }
  }
  if (!stream) {
    if (turnedDown) settle?.(0);
    // The last key is out of credits: no more music today.
    if (lastErr instanceof UpstreamError && lastErr.status === 402) return json(503, CLOSED, setCookie);
    return json(502, { code: "upstream", message: "The music model is unavailable right now." }, setCookie);
  }

  if (process.env.NODE_ENV === "development") stream = printed(stream, request.mode);

  const headers = new Headers({ "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  if (setCookie) headers.set("set-cookie", setCookie);
  return new Response(stream.pipeThrough(new TextEncoderStream()), { headers });
}
