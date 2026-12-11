import { MAX_TOKENS, streamChat, type ChunkUsage, type StreamCompletionOptions } from "./llm";

/**
 * Used when NEBIUS_MODEL is unset: the model docs/model-benchmark.md measured on
 * OpenRouter. Append "-fast" for Nebius's lower-latency flavor at twice the price.
 */
export const NEBIUS_DEFAULT_MODEL = "deepseek-ai/DeepSeek-V4.1-Flash-1017";

export const NEBIUS_URL = "https://api.tokenfactory.nebius.com/v1/chat/completions";

/** USD per million tokens, input and output (Nebius Token Factory, December 2026). */
const PRICES: Record<string, [number, number]> = {
  "deepseek-ai/DeepSeek-V4.1-Flash-1017": [0.3, 1.2],
  "deepseek-ai/DeepSeek-V4.1-Flash-1017-fast": [0.6, 2.4],
};
/**
 * Nebius reports tokens, not cost. A model missing from PRICES is counted at the
 * dearest text model listed, so the daily spend cap errs on the side of closing early.
 */
const UNKNOWN_PRICE: [number, number] = [3, 15];

export function nebiusCost(model: string, u: ChunkUsage): number {
  const [input, output] = PRICES[model] ?? UNKNOWN_PRICE;
  return ((u.prompt_tokens ?? 0) * input + (u.completion_tokens ?? 0) * output) / 1e6;
}

/** Stream a chat completion from Nebius Token Factory as plain text deltas. */
export async function streamCompletion(opts: StreamCompletionOptions): Promise<ReadableStream<string>> {
  return streamChat(
    "Nebius",
    NEBIUS_URL,
    {
      apiKey: opts.apiKey,
      body: {
        model: opts.model,
        messages: opts.messages,
        stream: true,
        temperature: 0.8,
        max_tokens: MAX_TOKENS,
        // Thinking first would delay the music and eat into max_tokens.
        chat_template_kwargs: { enable_thinking: false },
        stream_options: { include_usage: true },
      },
      signal: opts.signal,
    },
    { onUsage: opts.onUsage, costOf: (u) => nebiusCost(opts.model, u) },
  );
}
