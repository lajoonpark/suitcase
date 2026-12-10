import type { ComposeRequest } from "@/lang/prompt";

export class ComposeError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly kind?: string,
  ) {
    super(message);
    this.name = "ComposeError";
  }
}

/** POST /api/compose and yield the streamed OpenUI Lang text chunk by chunk. */
export async function* composeStream(req: ComposeRequest, signal: AbortSignal): AsyncIterable<string> {
  let res: Response;
  try {
    res = await fetch("/api/compose", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req),
      signal,
    });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new ComposeError(0, "network", "Could not reach the server.");
  }
  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => ({}))) as { code?: string; message?: string; kind?: string };
    throw new ComposeError(res.status, data.code ?? "upstream", data.message ?? "Something went wrong.", data.kind);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      if (value) yield value;
    }
  } finally {
    reader.releaseLock();
  }
}
