import { beforeEach, describe, expect, it } from "vitest";
import { FakeRedis } from "@/test/fakeRedis";
import { addSpend, checkAndConsume, reserveSpend, TYPICAL_COST_USD, visitorKeys } from "./quota";

const today = "2026-12-11";
const keys = (cookieId: string, ipHash = "ip-1") => ({ cookieId, ipHash });

describe("checkAndConsume", () => {
  let redis: FakeRedis;
  beforeEach(() => {
    redis = new FakeRedis();
  });

  it("allows 50 requests a day and denies the next", async () => {
    for (let i = 0; i < 50; i++) expect((await checkAndConsume(redis, keys("a"), "request", today)).ok).toBe(true);
    expect(await checkAndConsume(redis, keys("a"), "request", today)).toEqual({ ok: false, remaining: 0 });
    expect((await checkAndConsume(redis, keys("a"), "request", "2026-12-12")).ok).toBe(true);
  });

  it("still denies a new cookie from the same IP", async () => {
    for (let i = 0; i < 50; i++) await checkAndConsume(redis, keys("a"), "request", today);
    expect((await checkAndConsume(redis, keys("b"), "request", today)).ok).toBe(false);
  });

  it("does not count denied calls", async () => {
    for (let i = 0; i < 50; i++) await checkAndConsume(redis, keys("a"), "request", today);
    const snapshot = new Map(redis.store);
    await checkAndConsume(redis, keys("a"), "request", today);
    expect(redis.store).toEqual(snapshot);
  });

  it("holds against a burst of requests, and the refused ones don't count", async () => {
    const burst = await Promise.all(Array.from({ length: 200 }, (_, i) => checkAndConsume(redis, keys(`c${i}`), "request", today)));
    expect(burst.filter((a) => a.ok)).toHaveLength(50);
    expect([...redis.store.values()].reduce<number>((sum, n) => sum + Number(n), 0)).toBe(100); // each of the 50 once by cookie, once by IP
  });

  it("reports what is left", async () => {
    expect(await checkAndConsume(redis, keys("a"), "request", today)).toEqual({ ok: true, remaining: 49 });
  });
});

describe("spend cap", () => {
  it("closes once today's spend passes the cap", async () => {
    const redis = new FakeRedis();
    expect(await reserveSpend(redis, today, 5)).toBe(true);
    await addSpend(redis, today, 5.01);
    expect(await reserveSpend(redis, today, 5)).toBe(false);
    expect(await reserveSpend(redis, "2026-12-12", 5)).toBe(true);
  });

  it("holds against a burst of requests, and a refused one sets nothing aside", async () => {
    const redis = new FakeRedis();
    const cap = TYPICAL_COST_USD * 4.5;
    const answers = await Promise.all(Array.from({ length: 50 }, () => reserveSpend(redis, today, cap)));
    expect(answers.filter(Boolean)).toHaveLength(5);
    expect(await redis.get(`spend:${today}`)).toBeCloseTo(TYPICAL_COST_USD * 5);
  });
});

describe("visitorKeys", () => {
  it("issues a cookie id when missing and hashes the first forwarded IP", () => {
    const k = visitorKeys(new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" } }));
    expect(k.cookieId).toMatch(/^[0-9a-f-]{36}$/);
    expect(k.setCookie).toContain(`sc_vid=${k.cookieId}`);
    expect(k.setCookie).toContain("HttpOnly");
    expect(k.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(k.ipHash).not.toContain("1.2.3.4");
    const same = visitorKeys(new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4" } }));
    expect(same.ipHash).toBe(k.ipHash);
  });

  it("reuses an existing cookie", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    const k = visitorKeys(new Request("http://x", { headers: { cookie: `a=b; sc_vid=${id}` } }));
    expect(k).toMatchObject({ cookieId: id, setCookie: undefined });
  });
});
