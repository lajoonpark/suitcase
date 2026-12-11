// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeRedis } from "@/test/fakeRedis";

const { redis, streamCompletion } = vi.hoisted(() => ({
  redis: { current: null as unknown },
  streamCompletion: vi.fn(),
}));

vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: () => redis.current } }));
vi.mock("@/server/openrouter", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/openrouter")>()),
  streamCompletion,
}));

import { UpstreamError } from "@/server/openrouter";
import { addSpend, todayKey, TYPICAL_COST_USD } from "@/server/quota";
import { POST } from "./route";

const BYOK = "sk-or-v1-visitor-secret-123";

function request(body: unknown, ip = "9.9.9.9"): Request {
  return new Request("http://localhost/api/compose", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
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
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("prints what the model wrote in development only, without the key", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await (await POST(request({ mode: "new", prompt: "sad", byokKey: BYOK }))).text();
    vi.stubEnv("NODE_ENV", "production");
    await (await POST(request({ mode: "new", prompt: "sad", byokKey: BYOK }))).text();
    expect(log).not.toHaveBeenCalled();
    vi.stubEnv("NODE_ENV", "development");
    const res = await POST(request({ mode: "new", prompt: "sad", byokKey: BYOK }));
    expect(await res.text()).toBe("root = ");
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).toContain("root = ");
    expect(JSON.stringify(log.mock.calls)).not.toContain(BYOK);
  });

  it("streams OpenUI Lang with the server key on the free tier and sets a visitor cookie", async () => {
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(res.headers.get("set-cookie")).toContain("sc_vid=");
    expect(await res.text()).toBe("root = ");
    expect(streamCompletion.mock.calls[0][0].apiKey).toBe("server-key");
  });

  it("answers 429 once the free songs are used up", async () => {
    for (let i = 0; i < 3; i++) await POST(request({ mode: "new", prompt: "sad" }));
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ code: "quota", kind: "song" });
  });

  it("counts the bars written while a song plays apart from the songs", async () => {
    for (let i = 0; i < 120; i++) await POST(request({ mode: "next", prompt: "sad", fromBar: 9, toBar: 10 }));
    const res = await POST(request({ mode: "next", prompt: "sad", fromBar: 11, toBar: 12 }));
    expect(await res.json()).toMatchObject({ code: "quota", kind: "section" });
    expect((await POST(request({ mode: "new", prompt: "sad" }))).status).toBe(200);
  });

  it("skips the quota for a visitor's own key", async () => {
    for (let i = 0; i < 3; i++) await POST(request({ mode: "new", prompt: "sad" }));
    const res = await POST(request({ mode: "new", prompt: "sad", byokKey: BYOK }));
    expect(res.status).toBe(200);
    expect(streamCompletion.mock.calls.at(-1)![0].apiKey).toBe(BYOK);
  });

  it("closes the free tier once the daily spend cap is reached", async () => {
    await addSpend(fake, todayKey(), 5.01);
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: "free_tier_closed" });
  });

  it("records the free tier's spend from usage", async () => {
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

  it("reports a rejected visitor key as bad_key", async () => {
    streamCompletion.mockRejectedValue(new UpstreamError(401, "OpenRouter responded 401"));
    const res = await POST(request({ mode: "new", prompt: "sad", byokKey: BYOK }));
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ code: "bad_key" });
  });

  it("tells the visitor when their key has no credits", async () => {
    streamCompletion.mockRejectedValue(new UpstreamError(402, "OpenRouter responded 402"));
    const res = await POST(request({ mode: "new", prompt: "sad", byokKey: BYOK }));
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ code: "no_credits" });
  });

  it("reports a key OpenRouter forbids as bad_key", async () => {
    streamCompletion.mockRejectedValue(new UpstreamError(403, "OpenRouter responded 403"));
    const res = await POST(request({ mode: "new", prompt: "sad", byokKey: BYOK }));
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ code: "bad_key" });
  });

  it("closes the free tier when the server key runs out of credits", async () => {
    streamCompletion.mockRejectedValue(new UpstreamError(402, "OpenRouter responded 402"));
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: "free_tier_closed" });
  });

  it("answers 502 when OpenRouter is down", async () => {
    streamCompletion.mockRejectedValue(new UpstreamError(503, "OpenRouter responded 503"));
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ code: "upstream" });
  });

  it("rejects an over-long prompt", async () => {
    const res = await POST(request({ mode: "new", prompt: "x".repeat(500) }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "bad_request" });
  });

  it("keeps the free tier closed in production without Redis", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("NODE_ENV", "production");
    const res = await POST(request({ mode: "new", prompt: "sad" }));
    expect(res.status).toBe(503);
  });

  it("never logs the visitor's key", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    streamCompletion.mockRejectedValueOnce(new UpstreamError(401, "OpenRouter responded 401"));
    await POST(request({ mode: "new", prompt: "sad", byokKey: BYOK }));
    await POST(request({ mode: "next", prompt: "sad", byokKey: BYOK, fromBar: 2, toBar: 8 }));
    const logged = spies.flatMap((s) => s.mock.calls.flat().map((a) => String(a)));
    expect(logged.some((line) => line.includes(BYOK))).toBe(false);
  });
});
