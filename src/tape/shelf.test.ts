import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tape } from "@/test/helpers";
import type { Tape } from "./tape";

const KEY = "suitcase.tapes";
const named = (id: string, savedAt = 1): Tape => ({ ...tape(), id, savedAt });
/** A shelf as a fresh page has it. */
async function freshShelf() {
  vi.resetModules();
  const { useShelf, SHELF_SIZE } = await import("./shelf");
  useShelf.getState().open();
  return { shelf: () => useShelf.getState(), ids: () => useShelf.getState().tapes.map((t) => t.id), SHELF_SIZE };
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("useShelf", () => {
  it("is still there after a reload", async () => {
    const first = await freshShelf();
    first.shelf().put(named("a"));
    first.shelf().put(named("b"));
    expect((await freshShelf()).ids()).toEqual(["b", "a"]);
  });

  it("replaces a tape it has, and puts it in front", async () => {
    const s = await freshShelf();
    s.shelf().put(named("a", 1));
    s.shelf().put(named("b", 2));
    s.shelf().put(named("a", 3));
    expect(s.ids()).toEqual(["a", "b"]);
    expect(s.shelf().tapes[0].savedAt).toBe(3);
  });

  it("drops the oldest when it is full, and any you erase", async () => {
    const s = await freshShelf();
    for (let i = 0; i <= s.SHELF_SIZE; i++) s.shelf().put(named(`t${i}`));
    expect(s.ids()).toHaveLength(30);
    expect(s.ids()).not.toContain("t0");
    s.shelf().erase("t5");
    expect((await freshShelf()).ids()).not.toContain("t5");
  });

  it("keeps the tapes another window has put there", async () => {
    const here = await freshShelf();
    const there = await freshShelf();
    here.shelf().put(named("here"));
    there.shelf().put(named("there"));
    expect((await freshShelf()).ids()).toEqual(["there", "here"]);
  });

  it("loses a spoiled tape but not the good ones", async () => {
    localStorage.setItem(KEY, JSON.stringify([named("good"), { id: "bad" }, 7, named("also good")]));
    expect((await freshShelf()).ids()).toEqual(["good", "also good"]);
    localStorage.setItem(KEY, "{not json");
    expect((await freshShelf()).ids()).toEqual([]);
  });

  it("makes room when the browser has none left", async () => {
    const s = await freshShelf();
    for (const id of ["a", "b", "c"]) s.shelf().put(named(id));
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (JSON.parse(value).length > 2) throw new DOMException("full", "QuotaExceededError");
      real.call(this, key, value);
    });
    s.shelf().put(named("d"));
    expect(s.ids()).toEqual(["d", "c"]);
    expect((await freshShelf()).ids()).toEqual(["d", "c"]);
  });

  it("works without storage, for as long as the page is open", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    const s = await freshShelf();
    s.shelf().put(named("a"));
    s.shelf().put(named("b"));
    expect(s.ids()).toEqual(["b", "a"]);
  });
});
