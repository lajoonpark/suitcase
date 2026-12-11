import { MAX_TOKENS, streamChat, type StreamCompletionOptions } from "./llm";

export { UpstreamError, type ChatMessage, type StreamCompletionOptions, type Usage } from "./llm";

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

/** Stream a chat completion from OpenRouter as plain text deltas. */
export async function streamCompletion(opts: StreamCompletionOptions): Promise<ReadableStream<string>> {
  return streamChat(
    "OpenRouter",
    OPENROUTER_URL,
    {
      apiKey: opts.apiKey,
      headers: { "X-Title": "Suitcase" },
      body: {
        model: opts.model,
        messages: opts.messages,
        stream: true,
        temperature: 0.8,
        max_tokens: MAX_TOKENS,
        // Thinking first would delay the music and eat into max_tokens.
        reasoning: { effort: ALWAYS_THINKS.test(opts.model) ? "minimal" : "none" },
        provider: { sort: "throughput", ignore: BROKEN_HOSTS },
        usage: { include: true },
      },
      signal: opts.signal,
    },
    { onUsage: opts.onUsage, costOf: (u) => u.cost ?? 0 },
  );
}
