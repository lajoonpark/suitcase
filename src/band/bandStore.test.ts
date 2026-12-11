import { beforeEach, describe, expect, it } from "vitest";
import { deskMix } from "@/levers/trimStore";
import { useBandStore } from "./bandStore";
import { DEFAULT_CAST } from "./sounds";

const band = () => useBandStore.getState();

describe("useBandStore", () => {
  beforeEach(() => band().reset());

  it("puts a sound in its own chair and leaves the others alone", () => {
    band().setSound("violin");
    expect(band().cast).toEqual({ ...DEFAULT_CAST, piano: "violin" });
  });

  it("sits a player out once, and brings them back", () => {
    band().setOut("drums", true);
    band().setOut("drums", true);
    expect(band().out).toEqual(["drums"]);
    band().setOut("drums", false);
    expect(band().out).toEqual([]);
  });

  it("forgets a direction that is taken back", () => {
    band().setNote("bass", "busier");
    band().setNote("piano", "simpler");
    band().setNote("bass", null);
    expect(band().notes).toEqual({ piano: "simpler" });
  });

  it("starts over with the usual band", () => {
    band().load({ cast: { ...DEFAULT_CAST, bass: "synth bass" }, out: ["guitar"], notes: { piano: "busier" } });
    expect(band().cast.bass).toBe("synth bass");
    band().reset();
    expect(band()).toMatchObject({ cast: DEFAULT_CAST, out: [], notes: {} });
  });

  it("is part of the mix: who sits out is not heard or seen", () => {
    band().setOut("bass", true);
    expect(deskMix().out).toEqual(["bass"]);
  });
});
