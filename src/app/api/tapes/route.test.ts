// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeRedis } from "@/test/fakeRedis";
import { tape } from "@/test/helpers";

const { redis } = vi.hoisted(() => ({ redis: { current: null as unknown } }));
vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: () => redis.current } }));

import { findTape, tapeStore } from "@/server/tapes";
import { POST } from "./route";

const send = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request("http://localhost/api/tapes", {
      method: "POST",
      headers: { "x-forwarded-for": "9.9.9.9", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("POST /api/tapes", () => {
  const fake = new FakeRedis();
  const kept = () => [...fake.store.keys()].filter((k) => k.startsWith("tape:"));

  beforeEach(() => {
    fake.store.clear();
    redis.current = fake;
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("keeps a tape and says where", async () => {
    const res = await send(tape());
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("sc_vid=");
    const { id } = await res.json();
    expect(await findTape(fake, id)).toEqual(tape());
  });

  it("refuses what isn't a tape, or is more than one, and keeps nothing", async () => {
    for (const body of ["{not json", "null", { ...tape(), v: 2 }, { ...tape(), byokKey: "sk-or-secret" }]) {
      const res = await send(body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ code: "bad_request", message: "That song can't be shared." });
    }
    expect(kept()).toEqual([]);
  });

  it("refuses a song that is too long, and reads no more of it than it must", async () => {
    const tooLong = { code: "too_long", message: "This song is too long for a link. Save the audio instead." };
    const res = await send({ ...tape(), program: `root = Song(${"x".repeat(200_000)}` });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual(tooLong);
    const parse = vi.spyOn(JSON, "parse");
    const huge = await send("[".repeat(250_001));
    expect(huge.status).toBe(413);
    expect(parse).not.toHaveBeenCalled();
    expect(kept()).toEqual([]);
  });

  it("makes 30 links a day for a visitor, and a refused one doesn't count", async () => {
    await send({ ...tape(), v: 2 });
    for (let i = 0; i < 30; i++) expect((await send(tape())).status).toBe(200);
    const res = await send(tape());
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ code: "quota", message: "That's all the links for today." });
    expect(kept()).toHaveLength(30);
  });

  it("keeps nothing for other websites", async () => {
    const res = await send(tape(), { "sec-fetch-site": "cross-site", origin: "https://evil.example" });
    expect(res.status).toBe(403);
    expect(fake.store.size).toBe(0);
  });

  const unavailable = { code: "unavailable", message: "Links aren't working right now. Save the audio instead." };

  it("says so when the database doesn't answer", async () => {
    redis.current = fake;
    vi.spyOn(fake, "set").mockRejectedValue(new Error("down"));
    const res = await send(tape());
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual(unavailable);
  });

  it("without a database, works from memory in development and is refused in production", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("NODE_ENV", "development");
    const res = await send(tape());
    expect(res.status).toBe(200);
    expect(await findTape((await tapeStore())!, (await res.json()).id)).toEqual(tape());
    vi.stubEnv("NODE_ENV", "production");
    const refused = await send(tape());
    expect(refused.status).toBe(503);
    expect(await refused.json()).toEqual(unavailable);
  });
});
