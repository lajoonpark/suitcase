import { beforeEach, describe, expect, it } from "vitest";
import { deskMix } from "@/levers/trimStore";
import { USUAL_VOLUMES } from "@/music/types";
import { useBandStore } from "./bandStore";
import { DEFAULT_CAST } from "./sounds";

const band = () => useBandStore.getState();

describe("useBandStore", () => {
  beforeEach(() => {
    band().reset();
    band().load({ ...band(), volumes: USUAL_VOLUMES });
  });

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
    band().load({ cast: { ...DEFAULT_CAST, bass: "synth bass" }, out: ["guitar"], notes: { piano: "busier" }, volumes: USUAL_VOLUMES });
    expect(band().cast.bass).toBe("synth bass");
    band().reset();
    expect(band()).toMatchObject({ cast: DEFAULT_CAST, out: [], notes: {} });
  });

  it("turns one player up or down, between silent and one and a half times the usual", () => {
    band().setVolume("drums", 1.2);
    expect(band().volumes).toEqual({ ...USUAL_VOLUMES, drums: 1.2 });
    band().setVolume("drums", 9);
    band().setVolume("bass", -1);
    expect(band().volumes).toEqual({ ...USUAL_VOLUMES, drums: 1.5, bass: 0 });
    expect(deskMix().volumes).toEqual({ ...USUAL_VOLUMES, drums: 1.5, bass: 0 });
  });

  it("keeps the volumes for the next song: they are for the listener's ears, not for the song", () => {
    band().setVolume("drums", 1.3);
    band().setOut("bass", true);
    band().reset();
    expect(band().out).toEqual([]);
    expect(band().volumes.drums).toBe(1.3);
  });

  it("is part of the mix: who sits out is not heard or seen", () => {
    band().setOut("bass", true);
    expect(deskMix().out).toEqual(["bass"]);
  });
});
