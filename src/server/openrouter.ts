import { createParser, type EventSourceMessage } from "eventsource-parser";

/** Used when SUITCASE_MODEL is unset. Not benchmarked yet (docs/model-benchmark.md). */
export const DEFAULT_MODEL = "meta/muse-ember-1.1:free";

export const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

/**
 * Hosts never to use. Particle AI stops sending text at repeating drum patterns
 * ("x.x.x.x.") and reports "length" (3 of 3 tries on 2026-12-11; other hosts 0 of 13).
 */
const BROKEN_HOSTS = ["particle-ai"];
/** Models that always think, and refuse a request that says not to. */
const ALWAYS_THINKS = /^meta\/muse-/;
/** Far more than a few bars need: a runaway answer stops here. */
const MAX_TOKENS = 3000;

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface Usage {
  costUsd: number;
  completionTokens: number;
}

export class UpstreamError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

export interface StreamCompletionOptions {
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  signal?: AbortSignal;
  onUsage?: (u: Usage) => void;
}

interface Chunk {
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { cost?: number; completion_tokens?: number };
  error?: { code?: number; message?: string };
}

/** Stream a chat completion from OpenRouter as plain text deltas. */
export async function streamCompletion(opts: StreamCompletionOptions): Promise<ReadableStream<string>> {
  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${opts.apiKey}`,
      "Content-Type": "application/json",
      "X-Title": "Suitcase",
    },
    body: JSON.stringify({
      model: opts.model,
      messages: opts.messages,
      stream: true,
      temperature: 0.8,
      max_tokens: MAX_TOKENS,
      // Thinking first would delay the music and eat into max_tokens.
      reasoning: { effort: ALWAYS_THINKS.test(opts.model) ? "minimal" : "none" },
      provider: { sort: "throughput", ignore: BROKEN_HOSTS },
      usage: { include: true },
    }),
    signal: opts.signal,
  });
  if (!res.ok || !res.body) {
    // The body may echo request details; keep only a short status line.
    throw new UpstreamError(res.status, `OpenRouter responded ${res.status}`);
  }

  let controllerRef: TransformStreamDefaultController<string>;
  let cutOff = false;
  const parser = createParser({
    onEvent(event: EventSourceMessage) {
      if (event.data === "[DONE]") return;
      let chunk: Chunk;
      try {
        chunk = JSON.parse(event.data);
      } catch {
        return;
      }
      if (chunk.error) {
        controllerRef.error(new UpstreamError(chunk.error.code ?? 502, chunk.error.message ?? "OpenRouter stream error"));
        return;
      }
      const text = chunk.choices?.[0]?.delta?.content;
      if (text) controllerRef.enqueue(text);
      if (chunk.choices?.[0]?.finish_reason === "length") cutOff = true;
      if (chunk.usage && opts.onUsage) {
        opts.onUsage({ costUsd: chunk.usage.cost ?? 0, completionTokens: chunk.usage.completion_tokens ?? 0 });
      }
    },
  });

  return res.body.pipeThrough(new TextDecoderStream()).pipeThrough(
    new TransformStream<string, string>({
      start(controller) {
        controllerRef = controller;
      },
      transform(text) {
        parser.feed(text);
      },
      flush(controller) {
        // Wait for the end: the usage arrives after the finish reason.
        if (cutOff) controller.error(new UpstreamError(502, "The answer was cut off"));
      },
    }),
  );
}
