import { describe, expect, it } from "vitest";
import { InvalidVideoIdentifierError } from "../src/errors.js";
import { resolveVideoId } from "../src/protocol/videoId.js";

const ID = "wTg5tqkScxU";

describe("resolveVideoId", () => {
  it("accepts a bare video id", () => {
    expect(resolveVideoId(ID)).toBe(ID);
  });

  it("accepts a watch URL", () => {
    expect(resolveVideoId(`https://www.youtube.com/watch?v=${ID}`)).toBe(ID);
  });

  it("accepts a watch URL with extra query params", () => {
    expect(resolveVideoId(`https://www.youtube.com/watch?v=${ID}&t=42s&list=PL123`)).toBe(ID);
  });

  it("accepts a mobile watch URL", () => {
    expect(resolveVideoId(`https://m.youtube.com/watch?v=${ID}`)).toBe(ID);
  });

  it("accepts a youtu.be short URL", () => {
    expect(resolveVideoId(`https://youtu.be/${ID}`)).toBe(ID);
  });

  it("accepts a youtu.be short URL with a query string", () => {
    expect(resolveVideoId(`https://youtu.be/${ID}?t=30`)).toBe(ID);
  });

  it("accepts an embed URL", () => {
    expect(resolveVideoId(`https://www.youtube.com/embed/${ID}`)).toBe(ID);
  });

  it("accepts a youtube-nocookie embed URL", () => {
    expect(resolveVideoId(`https://www.youtube-nocookie.com/embed/${ID}`)).toBe(ID);
  });

  it("accepts a shorts URL", () => {
    expect(resolveVideoId(`https://www.youtube.com/shorts/${ID}`)).toBe(ID);
  });

  it("accepts a live URL", () => {
    expect(resolveVideoId(`https://www.youtube.com/live/${ID}`)).toBe(ID);
  });

  it("accepts a URL without an explicit scheme", () => {
    expect(resolveVideoId(`youtube.com/watch?v=${ID}`)).toBe(ID);
  });

  it("trims surrounding whitespace", () => {
    expect(resolveVideoId(`  ${ID}  `)).toBe(ID);
  });

  it("throws for garbage input", () => {
    expect(() => resolveVideoId("not a video")).toThrow(InvalidVideoIdentifierError);
  });

  it("throws for a URL missing a video id", () => {
    expect(() => resolveVideoId("https://www.youtube.com/watch")).toThrow(InvalidVideoIdentifierError);
  });

  it("throws for an unrelated domain", () => {
    expect(() => resolveVideoId("https://example.com/watch?v=" + ID)).toThrow(InvalidVideoIdentifierError);
  });
});
