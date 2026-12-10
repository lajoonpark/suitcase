import { afterEach, describe, expect, it, vi } from "vitest";
import { clearByokKey, composeWithKey, readByokKey, saveByokKey } from "./byok";

afterEach(() => {
  clearByokKey();
  vi.unstubAllGlobals();
});

async function drain(it: AsyncIterable<string>) {
  let s = "";
  for await (const c of it) s += c;
  return s;
}

describe("BYOK", () => {
  it("sends the stored key with each request", async () => {
    saveByokKey("sk-or-mine");
    const fetchMock = vi.fn().mockResolvedValue(new Response("root = "));
    vi.stubGlobal("fetch", fetchMock);
    expect(await drain(composeWithKey({ mode: "new", prompt: "sad" }, new AbortController().signal))).toBe("root = ");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ byokKey: "sk-or-mine" });
  });

  it("forgets a key the server rejects", async () => {
    saveByokKey("sk-or-bad");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ code: "bad_key", message: "no" }, { status: 401 })));
    await expect(drain(composeWithKey({ mode: "new", prompt: "sad" }, new AbortController().signal))).rejects.toMatchObject({
      code: "bad_key",
    });
    expect(readByokKey()).toBeNull();
  });

  it("survives blocked storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readByokKey()).toBeNull();
    vi.restoreAllMocks();
  });
});
