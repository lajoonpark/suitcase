import { afterEach, describe, expect, it, vi } from "vitest";
import { UpstreamError } from "./llm";
import { NEBIUS_DEFAULT_MODEL, nebiusCost, streamCompletion } from "./nebius";

function sseResponse(lines: string[], status = 200): Response {
  const body = lines.map((l) => `data: ${l}\n\n`).join("");
  return new Response(body, { status, headers: { "content-type": "text/event-stream" } });
}

async function readAll(stream: ReadableStream<string>): Promise<string> {
  const reader = stream.getReader();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text;
    text += value;
  }
}

const messages = [{ role: "user" as const, content: "hi" }];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Nebius streamCompletion", () => {
  it("yields delta content and prices the usage from its tokens", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse([
        '{"choices":[{"delta":{"content":"root = "}}]}',
        '{"choices":[{"delta":{"content":"Song("},"finish_reason":"stop"}]}',
        '{"choices":[],"usage":{"prompt_tokens":2000,"completion_tokens":500}}',
        "[DONE]",
      ]),
    );
    vi.stubGlobal("fetch", fetchMock);
    const onUsage = vi.fn();
    const stream = await streamCompletion({ apiKey: "k", model: NEBIUS_DEFAULT_MODEL, messages, onUsage });
    expect(await readAll(stream)).toBe("root = Song(");
    // 2000 × $0.30/M + 500 × $1.20/M
    expect(onUsage).toHaveBeenCalledWith({ costUsd: expect.closeTo(0.0012, 8), completionTokens: 500 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.tokenfactory.nebius.com/v1/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer k");
    expect(JSON.parse(init.body)).toMatchObject({
      model: NEBIUS_DEFAULT_MODEL,
      stream: true,
      max_tokens: 3000,
      chat_template_kwargs: { enable_thinking: false },
      stream_options: { include_usage: true },
    });
  });

  it("counts a model it has no price for at the dearest rate, so the spend cap closes early rather than late", () => {
    const u = { prompt_tokens: 1_000_000, completion_tokens: 1_000_000 };
    expect(nebiusCost("someone/unknown-model", u)).toBe(18);
    expect(nebiusCost(`${NEBIUS_DEFAULT_MODEL}-fast`, u)).toBeCloseTo(3);
  });

  it("rejects with UpstreamError on a non-2xx status, naming Nebius", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 429 })));
    const err = await streamCompletion({ apiKey: "k", model: "m", messages }).catch((e) => e);
    expect(err).toBeInstanceOf(UpstreamError);
    expect(err.status).toBe(429);
    expect(err.message).toBe("Nebius responded 429");
  });

  it("errors the stream when the answer was cut off", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(sseResponse(['{"choices":[{"delta":{"content":"Drum"},"finish_reason":"length"}]}'])),
    );
    const stream = await streamCompletion({ apiKey: "k", model: "m", messages });
    await expect(readAll(stream)).rejects.toMatchObject({ message: expect.stringMatching(/cut off/) });
  });
});
