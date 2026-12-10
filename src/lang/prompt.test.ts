import { describe, expect, it } from "vitest";
import { buildMessages, composeRequestSchema } from "./prompt";

describe("buildMessages", () => {
  it("puts the OpenUI component library in the system prompt", () => {
    const [system, user] = buildMessages({ mode: "new", prompt: "sad" });
    expect(system.role).toBe("system");
    expect(system.content).toContain("Song(");
    expect(system.content).toContain("DrumPattern");
    expect(user.content).toContain("sad");
  });

  it("gives one writing order: bar by bar, with no instruction to write a whole part first", () => {
    const system = buildMessages({ mode: "new", prompt: "sad" })[0].content;
    expect(system).toContain("bar by bar");
    expect(system).not.toMatch(/then all (Chords|bass|piano)/i);
  });

  it("asks for every part inline in one array, with nothing suggesting named parts instead", () => {
    const system = buildMessages({ mode: "new", prompt: "sad" })[0].content;
    expect(system).toContain("exactly one parts array");
    expect(system).not.toMatch(/prefer references|use references|component definitions|hoisting|every defined name/i);
    expect(system).toContain("## Examples");
    expect(system).toContain("Arguments are POSITIONAL");
  });

  it("never shows the model the invalid fixture note", () => {
    expect(buildMessages({ mode: "new", prompt: "sad" })[0].content).not.toContain('"H4"');
  });

  it("asks a rewrite for notes only, in a bar range, at the current knob values", () => {
    const msgs = buildMessages({
      mode: "rewrite",
      prompt: "sad",
      fromBar: 5,
      toBar: 8,
      knobs: [{ label: "loneliness", value: 80 }],
      context: "root = ...",
    });
    const user = msgs[msgs.length - 1].content;
    expect(user).toContain("bars 5..8");
    expect(user).toContain("loneliness: 80/100");
    expect(user).toContain("root = ...");
    expect(user).toContain("empty knobs array []");
  });

  it("asks a continuation to pick up after the last bar", () => {
    const msgs = buildMessages({ mode: "continue", prompt: "sad", fromBar: 9, toBar: 16, context: "root = ..." });
    expect(msgs[msgs.length - 1].content).toContain("bars 9..16");
  });
});

describe("composeRequestSchema", () => {
  it("rejects empty and over-long prompts", () => {
    expect(composeRequestSchema.safeParse({ mode: "new", prompt: "" }).success).toBe(false);
    expect(composeRequestSchema.safeParse({ mode: "new", prompt: "x".repeat(301) }).success).toBe(false);
    expect(composeRequestSchema.safeParse({ mode: "new", prompt: "x".repeat(300) }).success).toBe(true);
  });
});
