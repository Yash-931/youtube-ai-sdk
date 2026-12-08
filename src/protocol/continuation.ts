import { randomBytes } from "node:crypto";
import { base64UrlPercentPad, concatBytes, encodeVarint, fieldBytes, fieldVarint } from "./protobuf.js";

// Fixed prefixes for the continuation message's outer and inner layers.
const OUTER_TAG = Uint8Array.from([0x92, 0xd6, 0xbe, 0x9e, 0x0b]);
const INNER_TAG = Uint8Array.from([0x92, 0x0a]);
const PANEL_IDENTIFIER = new TextEncoder().encode("PAyouchat");

function wrapInnerMessage(innerContent: Uint8Array): string {
  const innerMessage = concatBytes(INNER_TAG, encodeVarint(innerContent.length), innerContent);
  return base64UrlPercentPad(innerMessage);
}

function wrapOuterMessage(innerBase64: string): string {
  const outerContent = concatBytes(
    fieldBytes(2, PANEL_IDENTIFIER),
    fieldBytes(3, new TextEncoder().encode(innerBase64)),
  );
  const outerMessage = concatBytes(OUTER_TAG, encodeVarint(outerContent.length), outerContent);
  return base64UrlPercentPad(outerMessage);
}

/** A ~26-char random token, used as the per-conversation session id
 * (continuation field 4) and as the per-turn nonce (field 8). */
export function randomToken(numBytes = 20): string {
  return randomBytes(numBytes).toString("base64url").slice(0, 26);
}

/**
 * The minimal continuation shape used for a self-typed follow-up
 * question: `{1: 1, 2: videoId, 4: sessionToken}`. The question text and
 * conversation chaining live in plaintext `formData` instead — this
 * token itself stays constant across every turn of a conversation.
 */
export function buildMinimalContinuation(videoId: string, sessionToken: string): string {
  const enc = new TextEncoder();
  const innerContent = concatBytes(
    fieldVarint(1, 1),
    fieldBytes(2, enc.encode(videoId)),
    fieldBytes(4, enc.encode(sessionToken)),
  );
  return wrapOuterMessage(wrapInnerMessage(innerContent));
}

/**
 * The cold-start continuation shape, used to open a conversation with a
 * prompt (e.g. "Summarise the video") embedded directly in the token:
 * `{1: 1, 2: videoId, 3: text, 4: sessionToken, 5: {...}, 8: ownToken}`.
 * Fields 5 and 8 must be present or the request is rejected; their
 * values just need to look plausible, not match a specific derivation.
 */
export function buildColdStartContinuation(
  videoId: string,
  sessionToken: string,
  promptText: string,
  ownMessageToken: string = randomToken(),
): string {
  const enc = new TextEncoder();
  const field5 = concatBytes(
    fieldVarint(1, Date.now()), // timestamp/nonce
    fieldVarint(2, 1), // "is cold start" flag
    fieldVarint(5, 1), // trigger-source enum (1 = auto-summary)
  );
  const innerContent = concatBytes(
    fieldVarint(1, 1),
    fieldBytes(2, enc.encode(videoId)),
    fieldBytes(3, enc.encode(promptText)),
    fieldBytes(4, enc.encode(sessionToken)),
    fieldBytes(5, field5),
    fieldBytes(8, enc.encode(ownMessageToken)),
  );
  return wrapOuterMessage(wrapInnerMessage(innerContent));
}
