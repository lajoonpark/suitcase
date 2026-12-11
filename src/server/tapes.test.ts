// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { FakeRedis } from "@/test/fakeRedis";
import { tape } from "@/test/helpers";
import { findTape, saveTape, TAPE_ID, TAPE_TTL_SECONDS } from "./tapes";

describe("shared tapes", () => {
  it("come back as they were saved, each under an id of its own, for a year", async () => {
    const redis = new FakeRedis();
    const [a, b] = [await saveTape(redis, tape()), await saveTape(redis, { ...tape(), prompt: "another" })];
    expect(a).toMatch(TAPE_ID);
    expect(b).toMatch(TAPE_ID);
    expect(a).not.toBe(b);
    expect(await findTape(redis, a)).toEqual(tape());
    expect((await findTape(redis, b))!.prompt).toBe("another");
    expect(redis.ttl.get(`tape:${a}`)).toBe(TAPE_TTL_SECONDS);
    expect(TAPE_TTL_SECONDS).toBe(365 * 24 * 60 * 60);
  });

  it("are only looked for under something that can be an id", async () => {
    const redis = new FakeRedis();
    const get = vi.spyOn(redis, "get");
    for (const id of ["../x", "", "aaaaaaaaa", "aaaaaaaaaaa", "aaaaaaaaa*", "aaaaaaaaaa\n"]) expect(await findTape(redis, id)).toBeNull();
    expect(get).not.toHaveBeenCalled();
    expect(await findTape(redis, "aaaaaaaaaa")).toBeNull();
  });

  it("are checked again on the way out", async () => {
    const redis = new FakeRedis();
    await redis.set("tape:aaaaaaaaaa", { ...tape(), program: "<script>" }, { ex: 1 });
    expect(await findTape(redis, "aaaaaaaaaa")).toBeNull();
  });
});
