import { describe, expect, it } from "vitest";
import { parseCookieHeader, serializeCookieHeader } from "../src/protocol/cookies.js";

describe("parseCookieHeader", () => {
  it("parses a semicolon-separated cookie header", () => {
    const cookies = parseCookieHeader("A=1; B=two; C=three=four");
    expect(cookies.get("A")).toBe("1");
    expect(cookies.get("B")).toBe("two");
    expect(cookies.get("C")).toBe("three=four"); // only splits on the first '='
  });

  it("ignores empty segments", () => {
    const cookies = parseCookieHeader("A=1;; B=2;");
    expect(cookies.size).toBe(2);
  });

  it("round-trips through serializeCookieHeader", () => {
    const original = "A=1; B=two";
    expect(serializeCookieHeader(parseCookieHeader(original))).toBe(original);
  });
});
