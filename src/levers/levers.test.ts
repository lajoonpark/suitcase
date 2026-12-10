import { describe, expect, it } from "vitest";
import { parseLevers } from "./levers";

describe("parseLevers", () => {
  it("parses lever:direction pairs and skips unknown levers and bad tokens", () => {
    expect(parseLevers("tempo:-,space:+,bogus:+,loudness")).toEqual([
      { lever: "tempo", dir: -1 },
      { lever: "space", dir: 1 },
    ]);
  });
});
