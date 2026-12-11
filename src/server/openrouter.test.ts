import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MODEL, streamCompletion, UpstreamError } from "./openrouter";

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

describe("streamCompletion", () => {
  it("yields delta content and reports usage", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse([
        '{"choices":[{"delta":{"content":"root = "}}]}',
        '{"choices":[{"delta":{"content":"Song("}}]}',
        '{"choices":[{"delta":{}}],"usage":{"cost":0.0012,"completion_tokens":40}}',
        "[DONE]",
      ]),
    );
    vi.stubGlobal("fetch", fetchMock);
    const onUsage = vi.fn();
    const stream = await streamCompletion({ apiKey: "k", model: "m", messages, onUsage });
    expect(await readAll(stream)).toBe("root = Song(");
    expect(onUsage).toHaveBeenCalledWith({ costUsd: 0.0012, completionTokens: 40 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    const sent = JSON.parse(init.body);
    expect(sent).toMatchObject({ model: "m", stream: true, provider: { sort: "throughput" }, usage: { include: true } });
    expect(init.headers.Authorization).toBe("Bearer k");
  });

  it("turns reasoning off, so the music starts right away and thinking cannot use up max_tokens", async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse(["[DONE]"]));
    vi.stubGlobal("fetch", fetchMock);
    await readAll(await streamCompletion({ apiKey: "k", model: "m", messages }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).reasoning).toEqual({ effort: "none" });
  });

  it("has a model that can't stop thinking think as little as it can: it refuses to be asked for none", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => sseResponse(["[DONE]"]));
    vi.stubGlobal("fetch", fetchMock);
    await readAll(await streamCompletion({ apiKey: "k", model: DEFAULT_MODEL, messages }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ model: "meta/muse-ember-1.1:free", reasoning: { effort: "minimal" } });
  });

  it("stays away from the host that cuts answers off at a repeating drum pattern", async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse(["[DONE]"]));
    vi.stubGlobal("fetch", fetchMock);
    await readAll(await streamCompletion({ apiKey: "k", model: "m", messages }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).provider).toEqual({ sort: "throughput", ignore: ["particle-ai"] });
  });

  it("errors the stream when the answer was cut off, instead of passing half a song on as a whole one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        sseResponse([
          '{"choices":[{"delta":{"content":"DrumPattern(1, 2, "},"finish_reason":null}]}',
          '{"choices":[{"delta":{"content":""},"finish_reason":"length"}]}',
          '{"choices":[{"delta":{"content":""},"finish_reason":"length"}],"usage":{"cost":0.002,"completion_tokens":333}}',
        ]),
      ),
    );
    const onUsage = vi.fn();
    const stream = await streamCompletion({ apiKey: "k", model: "m", messages, onUsage });
    await expect(readAll(stream)).rejects.toMatchObject({ message: expect.stringMatching(/cut off/) });
    expect(onUsage).toHaveBeenCalledWith({ costUsd: 0.002, completionTokens: 333 }); // it still costs money
  });

  it("rejects with UpstreamError on a non-2xx status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 401 })));
    const err = await streamCompletion({ apiKey: "bad", model: "m", messages }).catch((e) => e);
    expect(err).toBeInstanceOf(UpstreamError);
    expect(err.status).toBe(401);
  });

  it("errors the stream when the provider sends an in-stream error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        sseResponse(['{"choices":[{"delta":{"content":"root"}}]}', '{"error":{"code":502,"message":"provider down"}}']),
      ),
    );
    const stream = await streamCompletion({ apiKey: "k", model: "m", messages });
    await expect(readAll(stream)).rejects.toBeInstanceOf(UpstreamError);
  });
});
