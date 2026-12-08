import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildAuthorizationHeader } from "../src/auth/sapisidhash.js";
import { AuthenticationError } from "../src/errors.js";

// Synthetic, obviously-fake cookie values — this test only checks the
// hash arithmetic is self-consistent and correctly labeled, never
// against a real account's secrets.
const cookies = new Map([
  ["SAPISID", "fake-sapisid-value"],
  ["__Secure-1PAPISID", "fake-1p-value"],
  ["__Secure-3PAPISID", "fake-3p-value"],
]);
const userSessionId = "000000000000000000000";
const now = 1_700_000_000_000; // fixed ms timestamp for a deterministic test

function expectedSegment(cookieValue: string): string {
  const ts = Math.floor(now / 1000);
  const preimage = `${userSessionId} ${ts} ${cookieValue} https://www.youtube.com`;
  const digest = createHash("sha1").update(preimage).digest("hex");
  return `${ts}_${digest}_u`;
}

describe("buildAuthorizationHeader", () => {
  it("produces three correctly-labeled, correctly-hashed segments", () => {
    const header = buildAuthorizationHeader(cookies, userSessionId, now);
    expect(header).toBe(
      `SAPISIDHASH ${expectedSegment("fake-sapisid-value")} ` +
        `SAPISID1PHASH ${expectedSegment("fake-1p-value")} ` +
        `SAPISID3PHASH ${expectedSegment("fake-3p-value")}`,
    );
  });

  it("throws AuthenticationError when a required cookie is missing", () => {
    const incomplete = new Map([["SAPISID", "fake-sapisid-value"]]);
    expect(() => buildAuthorizationHeader(incomplete, userSessionId, now)).toThrow(AuthenticationError);
  });
});
