import { createHash } from "node:crypto";
import { AuthenticationError } from "../errors.js";

const ORIGIN = "https://www.youtube.com";

// label -> cookie name for each of the three hash segments.
const HASH_SCHEMES: ReadonlyArray<readonly [label: string, cookieName: string]> = [
  ["SAPISIDHASH", "SAPISID"],
  ["SAPISID1PHASH", "__Secure-1PAPISID"],
  ["SAPISID3PHASH", "__Secure-3PAPISID"],
];

/** Google's first-party SAPISIDHASH auth scheme. The preimage order is
 * `userSessionId timestamp cookie origin` — the commonly cited public
 * formula omits userSessionId and produces an invalid hash. The trailing
 * `_u` marks that a user-session value was included, which is always
 * the case for a logged-in account. */
function sapisidhashSegment(cookieValue: string, timestampSeconds: number, userSessionId: string): string {
  const preimage = `${userSessionId} ${timestampSeconds} ${cookieValue} ${ORIGIN}`;
  const digest = createHash("sha1").update(preimage).digest("hex");
  return `${timestampSeconds}_${digest}_u`;
}

/** Builds a fresh `authorization` header. Must be recomputed per
 * request — the embedded timestamp has a short validity window. */
export function buildAuthorizationHeader(
  cookies: ReadonlyMap<string, string>,
  userSessionId: string,
  now: number = Date.now(),
): string {
  const timestampSeconds = Math.floor(now / 1000);
  const parts: string[] = [];
  for (const [label, cookieName] of HASH_SCHEMES) {
    const value = cookies.get(cookieName);
    if (!value) {
      throw new AuthenticationError(`Cookie header is missing "${cookieName}", required to sign requests.`);
    }
    parts.push(`${label} ${sapisidhashSegment(value, timestampSeconds, userSessionId)}`);
  }
  return parts.join(" ");
}
