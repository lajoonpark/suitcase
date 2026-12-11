// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeRedis } from "@/test/fakeRedis";

const { redis, streamCompletion, nebiusCompletion } = vi.hoisted(() => ({
  redis: { current: null as unknown },
  streamCompletion: vi.fn(),
  nebiusCompletion: vi.fn(),
}));

vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: () => redis.current } }));
vi.mock("@/server/openrouter", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/openrouter")>()),
  streamCompletion,
}));
vi.mock("@/server/nebius", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/nebius")>()),
  streamCompletion: nebiusCompletion,
}));

import { NEBIUS_DEFAULT_MODEL } from "@/server/nebius";
import { DEFAULT_MODEL, UpstreamError } from "@/server/openrouter";
import { addSpend, todayKey, TYPICAL_COST_USD } from "@/server/quota";
import { POST } from "./route";

function request(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/compose", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "9.9.9.9", ...headers },
    body: JSON.stringify(body),
  });
}

function textStream(text: string): ReadableStream<string> {
  return new ReadableStream({
    start(c) {
      c.enqueue(text);
      c.close();
    },
  });
}

describe("POST /api/compose", () => {
  // getRedis() caches its client, so every test shares one fake and clears it.
  const fake = new FakeRedis();

  beforeEach(() => {
    fake.store.clear();
    redis.current = fake;
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
    vi.stubEnv("OPENROUTER_API_KEY", "server-key");
    vi.stubEnv("FREE_TIER_DAILY_USD", "5");
    streamCompletion.mockReset();
    streamCompletion.mockImplementation(async () => textStream("root = "));
    nebiusCompletion.mockReset();
    nebiusCompletion.mockImplementation(async () => textStream("root = "));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("prints what the model wrote in development only, without the key", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await (await POST(request({ mode: "new", prompt: "sad" }))).text();
    vi.stubEnv("NODE_ENV", "production");
    await (await POST(request({ mode: "new", prompt: "sad" }))).text();
    expect(log).not.toHaveBeenCalled();
    vi.stubEnv("NODE_ENV", "development");
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(await res.text()).toBe("root = ");
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).toContain("root = ");
    expect(JSON.stringify(log.mock.calls)).not.toContain("server-key");
  });

  it("streams OpenUI Lang with the server key and sets a visitor cookie", async () => {
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(res.headers.get("set-cookie")).toContain("sc_vid=");
    expect(await res.text()).toBe("root = ");
    expect(streamCompletion.mock.calls[0][0].apiKey).toBe("server-key");
  });

  it("answers 429 after 50 requests in a day, songs and their next bars together", async () => {
    await POST(request({ mode: "new", prompt: "sad" }));
    for (let i = 0; i < 49; i++) await POST(request({ mode: "next", prompt: "sad", fromBar: 9, toBar: 10 }));
    expect(streamCompletion).toHaveBeenCalledTimes(50);
    for (const body of [{ mode: "new", prompt: "sad" }, { mode: "next", prompt: "sad", fromBar: 11, toBar: 12 }]) {
      const res = await POST(request(body));
      expect(res.status).toBe(429);
      expect(await res.json()).toMatchObject({ code: "quota" });
    }
    expect(streamCompletion).toHaveBeenCalledTimes(50);
  });

  it("never uses a key sent by a visitor", async () => {
    await POST(request({ mode: "new", prompt: "sad", byokKey: "sk-or-visitor" }));
    expect(streamCompletion.mock.calls[0][0].apiKey).toBe("server-key");
  });

  it("closes once the daily spend cap is reached", async () => {
    await addSpend(fake, todayKey(), 5.01);
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: "closed" });
  });

  it("records the spend from usage", async () => {
    streamCompletion.mockImplementation(async (opts: { onUsage?: (u: { costUsd: number; completionTokens: number }) => void }) => {
      opts.onUsage?.({ costUsd: 0.25, completionTokens: 100 });
      return textStream("root = ");
    });
    await (await POST(request({ mode: "new", prompt: "sad" }))).text();
    await vi.waitFor(async () => expect(Number(await fake.get(`spend:${todayKey()}`))).toBeCloseTo(0.25));
  });

  it("counts a request that is cancelled before its cost is known, but not one that never started", async () => {
    const spent = async () => Number(await fake.get(`spend:${todayKey()}`));
    await (await POST(request({ mode: "new", prompt: "sad" }))).text(); // no usage arrives
    expect(await spent()).toBeCloseTo(TYPICAL_COST_USD);
    streamCompletion.mockRejectedValue(new UpstreamError(500, "OpenRouter responded 500"));
    await POST(request({ mode: "new", prompt: "sad" }));
    await vi.waitFor(async () => expect(await spent()).toBeCloseTo(TYPICAL_COST_USD));
  });

  it("closes when the server key runs out of credits", async () => {
    streamCompletion.mockRejectedValue(new UpstreamError(402, "OpenRouter responded 402"));
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: "closed" });
  });

  it("answers 502 when OpenRouter is down", async () => {
    streamCompletion.mockRejectedValue(new UpstreamError(503, "OpenRouter responded 503"));
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ code: "upstream" });
  });

  describe("with a Nebius key", () => {
    beforeEach(() => vi.stubEnv("NEBIUS_API_KEY", "nebius-key"));

    it("asks Nebius first, with its own key and model", async () => {
      const res = await POST(request({ mode: "new", prompt: "sad" }));
      expect(await res.text()).toBe("root = ");
      expect(nebiusCompletion.mock.calls[0][0]).toMatchObject({ apiKey: "nebius-key", model: NEBIUS_DEFAULT_MODEL });
      expect(streamCompletion).not.toHaveBeenCalled();
    });

    it("uses NEBIUS_MODEL when it is set", async () => {
      vi.stubEnv("NEBIUS_MODEL", "zai-org/GLM-5.3-Flash");
      await (await POST(request({ mode: "new", prompt: "sad" }))).text();
      expect(nebiusCompletion.mock.calls[0][0].model).toBe("zai-org/GLM-5.3-Flash");
    });

    it.each([500, 429, 402])("falls back to OpenRouter when Nebius answers %i", async (status) => {
      nebiusCompletion.mockRejectedValue(new UpstreamError(status, `Nebius responded ${status}`));
      const res = await POST(request({ mode: "new", prompt: "sad" }));
      expect(res.status).toBe(200);
      expect(await res.text()).toBe("root = ");
      expect(streamCompletion.mock.calls[0][0]).toMatchObject({ apiKey: "server-key", model: DEFAULT_MODEL });
    });

    it("logs which host failed, by status only and never with the key", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      nebiusCompletion.mockRejectedValue(new UpstreamError(400, "Nebius responded 400"));
      await (await POST(request({ mode: "new", prompt: "sad" }))).text();
      expect(warn).toHaveBeenCalledWith("[compose] Nebius failed: 400");
      expect(JSON.stringify(warn.mock.calls)).not.toContain("nebius-key");
    });

    it("falls back to OpenRouter when Nebius can't be reached", async () => {
      nebiusCompletion.mockRejectedValue(new TypeError("fetch failed"));
      const res = await POST(request({ mode: "new", prompt: "sad" }));
      expect(res.status).toBe(200);
      expect(streamCompletion).toHaveBeenCalledTimes(1);
    });

    it("doesn't ask OpenRouter for a visitor who has left", async () => {
      const controller = new AbortController();
      nebiusCompletion.mockImplementation(async () => {
        controller.abort();
        throw new DOMException("aborted", "AbortError");
      });
      const req = new Request(request({ mode: "new", prompt: "sad" }), { signal: controller.signal });
      await POST(req);
      expect(streamCompletion).not.toHaveBeenCalled();
    });

    it("answers 502 when both are down, and counts nothing spent", async () => {
      nebiusCompletion.mockRejectedValue(new UpstreamError(503, "Nebius responded 503"));
      streamCompletion.mockRejectedValue(new UpstreamError(503, "OpenRouter responded 503"));
      const res = await POST(request({ mode: "new", prompt: "sad" }));
      expect(res.status).toBe(502);
      expect(await res.json()).toMatchObject({ code: "upstream" });
      await vi.waitFor(async () => expect(Number(await fake.get(`spend:${todayKey()}`))).toBeCloseTo(0));
    });

    it("works with Nebius alone", async () => {
      vi.stubEnv("OPENROUTER_API_KEY", "");
      nebiusCompletion.mockRejectedValue(new UpstreamError(503, "Nebius responded 503"));
      const res = await POST(request({ mode: "new", prompt: "sad" }));
      expect(res.status).toBe(502);
      expect(streamCompletion).not.toHaveBeenCalled();
    });
  });

  it("closes without any key", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: "closed" });
  });

  it("rejects an over-long prompt", async () => {
    const res = await POST(request({ mode: "new", prompt: "x".repeat(500) }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "bad_request" });
  });

  it("refuses a body larger than any request, before it is parsed", async () => {
    const parse = vi.spyOn(JSON, "parse");
    const res = await POST(request({ mode: "new", prompt: "sad", padding: "x".repeat(200_000) }));
    expect(res.status).toBe(413);
    expect(parse).not.toHaveBeenCalled();
    expect(streamCompletion).not.toHaveBeenCalled();
  });

  it("doesn't play for other websites, and takes nothing off the visitor's day for it", async () => {
    const res = await POST(request({ mode: "new", prompt: "sad" }, { "sec-fetch-site": "cross-site", origin: "https://evil.example" }));
    expect(res.status).toBe(403);
    expect(streamCompletion).not.toHaveBeenCalled();
    expect(fake.store.size).toBe(0);
  });

  it("stays closed in production without Redis", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("NODE_ENV", "production");
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(res.status).toBe(503);
  });
});
