import { describe, expect, it } from "vitest";
import { stripMarkdown } from "../src/util/plainText.js";

describe("stripMarkdown", () => {
  it("strips bold, italic, inline code, links, headers, and bullets", () => {
    expect(stripMarkdown("**bold**")).toBe("bold");
    expect(stripMarkdown("_italic_ and *also italic*")).toBe("italic and also italic");
    expect(stripMarkdown("`inline code`")).toBe("inline code");
    expect(stripMarkdown("[a link](https://example.com)")).toBe("a link");
    expect(stripMarkdown("# Heading\ntext")).toBe("Heading\ntext");
    expect(stripMarkdown("- one\n- two")).toBe("one\ntwo");
  });

  it("leaves plain text untouched", () => {
    expect(stripMarkdown("Just plain text.")).toBe("Just plain text.");
  });
});
