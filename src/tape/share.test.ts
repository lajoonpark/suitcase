import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tape } from "@/test/helpers";
import { useShelf } from "./shelf";
import { handOver, shareTape, ShareError } from "./share";
import type { Tape } from "./tape";

const post = vi.fn<typeof fetch>();
const onShelf = (): Tape => useShelf.getState().tapes.find((t) => t.id === "mine")!;
let made = 0;

beforeEach(() => {
  localStorage.clear();
  useShelf.setState({ tapes: [] });
  useShelf.getState().put({ ...tape(), id: "mine", savedAt: 7 });
  made = 0;
  post.mockReset().mockImplementation(async () => Response.json({ id: `link${++made}` }));
  vi.stubGlobal("fetch", post);
});
afterEach(() => vi.unstubAllGlobals());

describe("shareTape", () => {
  it("makes one link for a song, however often it is asked for", async () => {
    expect(await shareTape(onShelf())).toEqual({ id: "link1", url: `${location.origin}/t/link1` });
    expect(await shareTape(onShelf())).toEqual({ id: "link1", url: `${location.origin}/t/link1` });
    expect(post).toHaveBeenCalledTimes(1);
    expect(onShelf()).toMatchObject({ savedAt: 7, link: { id: "link1" } });
  });

  it("sends the song and nothing else of the tape", async () => {
    await shareTape(onShelf());
    expect(JSON.parse(post.mock.calls[0][1]!.body as string)).toEqual(tape());
  });

  it("makes a new link once the song or the desk has changed, and leaves the old one be", async () => {
    await shareTape(onShelf());
    await shareTape({ ...onShelf(), program: tape().program.replace("Empty Rooms", "Full Rooms") });
    expect(onShelf().link!.id).toBe("link2");
    await shareTape({ ...onShelf(), desk: { ...tape().desk, out: ["drums"] } });
    expect(post).toHaveBeenCalledTimes(3);
  });

  it("makes a link for a song that isn't on the shelf, and leaves it off", async () => {
    expect((await shareTape({ ...tape(), id: "other", savedAt: 1 })).id).toBe("link1");
    expect(useShelf.getState().tapes.map((t) => t.id)).toEqual(["mine"]);
  });

  it("passes on why there is no link, in words for the visitor", async () => {
    post.mockResolvedValueOnce(Response.json({ code: "quota", message: "That's all the links for today." }, { status: 429 }));
    await expect(shareTape(onShelf())).rejects.toEqual(new ShareError("That's all the links for today."));
    post.mockResolvedValueOnce(new Response("<html>502</html>", { status: 502 }));
    await expect(shareTape(onShelf())).rejects.toEqual(new ShareError("Links aren't working right now. Save the audio instead."));
    post.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(shareTape(onShelf())).rejects.toBeInstanceOf(ShareError);
    expect(onShelf().link).toBeUndefined();
  });
});

describe("handOver", () => {
  const url = "https://suitcase.example/t/abc";
  const pointer = (coarse: boolean) => vi.stubGlobal("matchMedia", () => ({ matches: coarse }));
  const device = (parts: object) => vi.stubGlobal("navigator", parts);

  it("copies the link", async () => {
    pointer(false);
    const writeText = vi.fn(async () => {});
    device({ clipboard: { writeText }, share: vi.fn() });
    expect(await handOver(Promise.resolve(url), "Empty Rooms")).toBe("copied");
    expect(writeText).toHaveBeenCalledWith(url);
  });

  it("opens the system's share sheet on a phone, and takes a change of mind as an answer", async () => {
    pointer(true);
    const share = vi.fn(async () => {});
    device({ share });
    expect(await handOver(Promise.resolve(url), "Empty Rooms")).toBe("shared");
    expect(share).toHaveBeenCalledWith({ title: "“Empty Rooms” on Suitcase", url });
    device({ share: () => Promise.reject(new DOMException("", "AbortError")) });
    expect(await handOver(Promise.resolve(url), "Empty Rooms")).toBe("shared");
    device({ share: () => Promise.reject(new DOMException("", "NotAllowedError")) });
    expect(await handOver(Promise.resolve(url), "Empty Rooms")).toBe("blocked");
  });

  it("says when the browser lets neither happen", async () => {
    pointer(false);
    device({});
    expect(await handOver(Promise.resolve(url), "Empty Rooms")).toBe("blocked");
    device({ clipboard: { writeText: () => Promise.reject(new DOMException("", "NotAllowedError")) } });
    expect(await handOver(Promise.resolve(url), "Empty Rooms")).toBe("blocked");
  });

  it("passes on that there is no link", async () => {
    pointer(false);
    device({ clipboard: { writeText: async () => {} } });
    await expect(handOver(Promise.reject(new ShareError("no")), "x")).rejects.toEqual(new ShareError("no"));
  });
});
