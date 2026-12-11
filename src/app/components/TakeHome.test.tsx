import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDialogs } from "@/test/helpers";
import { TakeHome } from "./TakeHome";

const onAudio = vi.fn<() => Promise<void>>();
const onMidi = vi.fn<() => Promise<void>>();
const show = (cut = false) => render(<TakeHome open cut={cut} onClose={() => {}} onAudio={onAudio} onMidi={onMidi} />);
const press = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  openDialogs();
  onAudio.mockReset().mockResolvedValue();
  onMidi.mockReset().mockResolvedValue();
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
});
