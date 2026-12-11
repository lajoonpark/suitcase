// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fromElsewhere } from "./origin";

const from = (headers: Record<string, string>) =>
  fromElsewhere(new Request("https://suitcase.example/api/compose", { method: "POST", headers: { host: "suitcase.example", ...headers } }));

describe("fromElsewhere", () => {
  it("goes by what the browser says about where the request came from", () => {
    expect(from({ "sec-fetch-site": "same-origin", origin: "https://suitcase.example" })).toBe(false);
    expect(from({ "sec-fetch-site": "cross-site", origin: "https://evil.example" })).toBe(true);
    expect(from({ "sec-fetch-site": "same-site", origin: "https://other.suitcase.example" })).toBe(true);
  });

  it("compares addresses for browsers that don't say, as on a phone opening the development server", () => {
    expect(from({ host: "192.168.1.5:3000", origin: "http://192.168.1.5:3000" })).toBe(false);
    expect(from({ origin: "https://evil.example" })).toBe(true);
    expect(from({ origin: "null" })).toBe(true);
  });

  it("lets through what no browser sent: it can't borrow a visitor", () => {
    expect(from({})).toBe(false);
  });
});
