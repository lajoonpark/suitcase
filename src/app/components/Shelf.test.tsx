import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useShelf } from "@/tape/shelf";
import { openDialogs, tape } from "@/test/helpers";
import { Shelf } from "./Shelf";

const onPlay = vi.fn(() => true);
const onClose = vi.fn();
const show = () => render(<Shelf open onClose={onClose} onPlay={onPlay} />);
const titles = () => screen.queryAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const put = (id: string, title = "Empty Rooms") =>
  useShelf.getState().put({ ...tape(), program: tape().program.replace("Empty Rooms", title), id, savedAt: Date.UTC(2026, 11, 11, 12) });

beforeEach(() => {
  localStorage.clear();
  useShelf.setState({ tapes: [] });
  onPlay.mockReset().mockReturnValue(true);
  onClose.mockReset();
  openDialogs();
});

describe("Shelf", () => {
  it("says what it is for while it is empty", () => {
    show();
    expect(screen.getByRole("dialog", { name: "The tape shelf" })).toHaveTextContent("Every song you play lands here.");
    expect(screen.getByRole("dialog")).toHaveTextContent("Tapes stay in this browser.");
  });

  it("shows each tape with its song, its facts and its date, the newest first", () => {
    put("a");
    put("b", "Last Bus");
    show();
    expect(titles()).toEqual(["Last Bus", "Empty Rooms"]);
    const first = within(screen.getAllByRole("listitem")[0]);
    expect(first.getByText(/^A minor, \d+ BPM, 8 bars$/)).toBeInTheDocument();
    expect(first.getByText(/2026/)).toBeInTheDocument();
  });

  it("shows tapes another window has added", () => {
    put("a");
    useShelf.setState({ tapes: [] });
    show();
    expect(titles()).toEqual(["Empty Rooms"]);
  });

  it("plays a tape and gets out of the way", () => {
    put("a");
    show();
    fireEvent.click(screen.getByRole("button", { name: "Play Empty Rooms" }));
    expect(onPlay).toHaveBeenCalledWith("a");
    expect(onClose).toHaveBeenCalled();
  });

  it("stays and says so when a tape can't be played", () => {
    put("a");
    onPlay.mockReturnValue(false);
    show();
    fireEvent.click(screen.getByRole("button", { name: "Play Empty Rooms" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("“Empty Rooms” is damaged and can't be played.");
  });

  it("erases a tape, and puts it back when that was a slip", () => {
    put("a");
    put("b", "Last Bus");
    show();
    fireEvent.click(screen.getByRole("button", { name: "Erase Last Bus" }));
    expect(titles()).toEqual(["Empty Rooms"]);
    expect(screen.getByRole("status")).toHaveTextContent("“Last Bus” is erased.");
    fireEvent.click(screen.getByRole("button", { name: "Put it back" }));
    expect(titles()).toEqual(["Last Bus", "Empty Rooms"]);
  });
});
