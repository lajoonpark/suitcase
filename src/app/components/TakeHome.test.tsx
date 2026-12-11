import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ShareError } from "@/tape/share";
import { openDialogs } from "@/test/helpers";
import { TakeHome } from "./TakeHome";

const onAudio = vi.fn<() => Promise<void>>();
const onMidi = vi.fn<() => Promise<void>>();
const onLink = vi.fn<() => Promise<{ url: string; how: "copied" | "shared" | "blocked" }>>();
const words = ["a sad, lonely melody"];
const show = (cut = false) => render(<TakeHome open cut={cut} words={words} onClose={() => {}} onLink={onLink} onAudio={onAudio} onMidi={onMidi} />);
const press = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  openDialogs();
  onAudio.mockReset().mockResolvedValue();
  onMidi.mockReset().mockResolvedValue();
  onLink.mockReset();
});

describe("TakeHome", () => {
  it("makes the file you choose, once, and says when it is saved", async () => {
    show();
    await press("MIDI for Suno");
    expect(onMidi).toHaveBeenCalledTimes(1);
    expect(onAudio).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Saved to your downloads.");
  });

  it("says what it is doing while the audio is made, and makes no second one meanwhile", async () => {
    let finish!: () => void;
    onAudio.mockReturnValue(new Promise((r) => (finish = r)));
    show();
    await press("Audio file");
    expect(screen.getByRole("status")).toHaveTextContent("Making the file…");
    await press("Audio file");
    await press("MIDI for Suno");
    expect(onAudio).toHaveBeenCalledTimes(1);
    expect(onMidi).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(screen.getByRole("status")).not.toHaveTextContent("Making");
  });

  it("says when it didn't work, and can be tried again", async () => {
    onAudio.mockRejectedValueOnce(new Error("out of memory"));
    show();
    await press("Audio file");
    expect(screen.getByRole("status")).toHaveTextContent(/^That didn't work\. Try again\.$/);
    await press("Audio file");
    expect(onAudio).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });

  it("says how much of a very long song the audio file holds", () => {
    const { unmount } = show();
    expect(screen.getByText("A WAV, with the desk as it is now.")).toBeInTheDocument();
    unmount();
    show(true);
    expect(screen.getByText("A WAV of the first 10 minutes.")).toBeInTheDocument();
  });

  it("copies a link, after saying what goes along with it", async () => {
    onLink.mockResolvedValue({ url: "https://x/t/1", how: "copied" });
    show();
    expect(screen.getByRole("dialog")).toHaveTextContent("Anyone with it can play this song and carry it on. They'll see your words too: “a sad, lonely melody”.");
    await press("Copy a link");
    expect(onLink).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent(/^Link copied\.$/);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("shows the link, ready to be copied by hand, when the browser won't copy it", async () => {
    onLink.mockResolvedValue({ url: "https://x/t/1", how: "blocked" });
    show();
    await press("Copy a link");
    const field = screen.getByRole<HTMLInputElement>("textbox", { name: "Link to this song" });
    expect(field).toHaveValue("https://x/t/1");
    expect(field).toHaveFocus();
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 13]);
  });

  it("says why there is no link", async () => {
    onLink.mockRejectedValue(new ShareError("That's all the links for today."));
    show();
    await press("Copy a link");
    expect(screen.getByRole("status")).toHaveTextContent(/^That's all the links for today\.$/);
  });
});
