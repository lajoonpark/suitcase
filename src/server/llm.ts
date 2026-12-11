import { createParser, type EventSourceMessage } from "eventsource-parser";

/** Far more than a few bars need: a runaway answer stops here. */
export const MAX_TOKENS = 3000;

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

/** The usage object of an OpenAI-style stream: OpenRouter adds `cost`. */
export interface ChunkUsage {
  cost?: number;
  prompt_tokens?: number;
  completion_tokens?: number;
}

interface Chunk {
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: ChunkUsage | null;
  error?: { code?: number; message?: string };
}

/**
 * POST an OpenAI-style streaming chat completion and pass on its text deltas.
 * Rejects with UpstreamError before any text when the host turns it down.
 */
export async function streamChat(
  name: string,
  url: string,
  init: { apiKey: string; body: Record<string, unknown>; headers?: Record<string, string>; signal?: AbortSignal },
  usage: { onUsage?: (u: Usage) => void; costOf: (u: ChunkUsage) => number },
): Promise<ReadableStream<string>> {
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${init.apiKey}`, "Content-Type": "application/json", ...init.headers },
    body: JSON.stringify(init.body),
    signal: init.signal,
  });
  if (!res.ok || !res.body) {
    // The body may echo request details; keep only a short status line.
    throw new UpstreamError(res.status, `${name} responded ${res.status}`);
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
        controllerRef.error(new UpstreamError(chunk.error.code ?? 502, chunk.error.message ?? `${name} stream error`));
        return;
      }
      const text = chunk.choices?.[0]?.delta?.content;
      if (text) controllerRef.enqueue(text);
      if (chunk.choices?.[0]?.finish_reason === "length") cutOff = true;
      if (chunk.usage && usage.onUsage) {
        usage.onUsage({ costUsd: usage.costOf(chunk.usage), completionTokens: chunk.usage.completion_tokens ?? 0 });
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
