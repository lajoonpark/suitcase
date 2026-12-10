import { buildMessages, composeRequestSchema } from "@/lang/prompt";
import { DEFAULT_MODEL, streamCompletion, UpstreamError } from "@/server/openrouter";

export const maxDuration = 60;

function errorResponse(status: number, code: string, message: string): Response {
  return Response.json({ code, message }, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse(400, "bad_request", "Body must be JSON.");
  }
  const parsed = composeRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse(400, "bad_request", "Invalid compose request.");
  const request = parsed.data;

  const apiKey = request.byokKey ?? process.env.OPENROUTER_API_KEY;
  if (!apiKey) return errorResponse(502, "upstream", "The server has no OpenRouter key configured.");

  let stream: ReadableStream<string>;
  try {
    stream = await streamCompletion({
      apiKey,
      model: process.env.SUITCASE_MODEL || DEFAULT_MODEL,
      messages: buildMessages(request),
      signal: req.signal,
    });
  } catch (err) {
    if (err instanceof UpstreamError && err.status === 401) {
      return errorResponse(401, "bad_key", "OpenRouter rejected the API key.");
    }
    return errorResponse(502, "upstream", "The music model is unavailable right now.");
  }

  return new Response(stream.pipeThrough(new TextEncoderStream()), {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}
