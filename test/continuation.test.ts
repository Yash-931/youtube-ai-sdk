import { describe, expect, it } from "vitest";
import { buildColdStartContinuation, buildMinimalContinuation } from "../src/protocol/continuation.js";

// From analysis/curl-req-my-question — a real captured continuation for
// this exact (videoId, sessionToken) pair. Not a secret: the video id is
// public and the session token is an opaque conversation id, not an
// account credential.
const KNOWN_VIDEO_ID = "-J2po8-4ocM";
const KNOWN_SESSION_TOKEN = "CI-j-ITpwpgDFSubYwYds1ghUw";
const KNOWN_CONTINUATION =
  "kta-ngtREglQQXlvdWNoYXQaRGtnb3JDQUVTQ3kxS01uQnZPQzAwYjJOTklocERTUzFxTFVs" +
  "VWNIZHdaMFJHVTNWaVdYZFpaSE14WjJoVmR3JTNEJTNE";

describe("buildMinimalContinuation", () => {
  it("reproduces a known real continuation token byte-for-byte", () => {
    expect(buildMinimalContinuation(KNOWN_VIDEO_ID, KNOWN_SESSION_TOKEN)).toBe(KNOWN_CONTINUATION);
  });
});

// No captured fixture exists for the cold-start shape in this test suite,
// so it's verified by decoding our own encoder's output back into fields
// instead — a from-scratch decoder, independent of the encoder in
// src/protocol/protobuf.ts, so it can't share a bug with it.

function decodeBase64UrlPercentPad(text: string): Uint8Array {
  const base64 = text.replace(/%3D/g, "=").replace(/-/g, "+").replace(/_/g, "/");
  return new Uint8Array(Buffer.from(base64, "base64"));
}

function decodeVarint(bytes: Uint8Array, offset: number): [value: number, nextOffset: number] {
  let result = 0;
  let multiplier = 1;
  let pos = offset;
  while (true) {
    const byte = bytes[pos++]!;
    result += (byte & 0x7f) * multiplier;
    if ((byte & 0x80) === 0) break;
    multiplier *= 0x80;
  }
  return [result, pos];
}

function decodeFields(bytes: Uint8Array): Map<number, Uint8Array | number> {
  const fields = new Map<number, Uint8Array | number>();
  let offset = 0;
  while (offset < bytes.length) {
    const [tag, afterTag] = decodeVarint(bytes, offset);
    const fieldNumber = Math.floor(tag / 8);
    const wireType = tag % 8;
    if (wireType === 0) {
      const [value, afterValue] = decodeVarint(bytes, afterTag);
      fields.set(fieldNumber, value);
      offset = afterValue;
    } else if (wireType === 2) {
      const [length, afterLength] = decodeVarint(bytes, afterTag);
      fields.set(fieldNumber, bytes.slice(afterLength, afterLength + length));
      offset = afterLength + length;
    } else {
      throw new Error(`unexpected wire type ${wireType} for field ${fieldNumber}`);
    }
  }
  return fields;
}

// OUTER_TAG is a fixed 5-byte prefix, INNER_TAG a fixed 2-byte prefix (see
// continuation.ts) — skip past each, then decode the length-delimited
// fields that follow.
function unwrapContinuation(continuation: string): Map<number, Uint8Array | number> {
  const outerBytes = decodeBase64UrlPercentPad(continuation);
  const [, afterOuterLength] = decodeVarint(outerBytes, 5);
  const outerFields = decodeFields(outerBytes.slice(afterOuterLength));

  const innerBase64 = new TextDecoder().decode(outerFields.get(3) as Uint8Array);
  const innerBytes = decodeBase64UrlPercentPad(innerBase64);
  const [, afterInnerLength] = decodeVarint(innerBytes, 2);
  return decodeFields(innerBytes.slice(afterInnerLength));
}

describe("buildColdStartContinuation", () => {
  it("encodes the video id, prompt text, session token, and own message token as readable fields", () => {
    const continuation = buildColdStartContinuation(
      KNOWN_VIDEO_ID,
      KNOWN_SESSION_TOKEN,
      "Summarise the video",
      "ownToken1234567890abcdef",
    );

    const fields = unwrapContinuation(continuation);
    const dec = new TextDecoder();

    expect(dec.decode(fields.get(2) as Uint8Array)).toBe(KNOWN_VIDEO_ID);
    expect(dec.decode(fields.get(3) as Uint8Array)).toBe("Summarise the video");
    expect(dec.decode(fields.get(4) as Uint8Array)).toBe(KNOWN_SESSION_TOKEN);
    expect(dec.decode(fields.get(8) as Uint8Array)).toBe("ownToken1234567890abcdef");
  });

  it("embeds the cold-start flag, trigger-source enum, and a fresh timestamp in field 5", () => {
    const before = Date.now();
    const continuation = buildColdStartContinuation(KNOWN_VIDEO_ID, KNOWN_SESSION_TOKEN, "Summarise the video");
    const after = Date.now();

    const fields = unwrapContinuation(continuation);
    const field5 = decodeFields(fields.get(5) as Uint8Array);

    expect(field5.get(2)).toBe(1); // "is cold start" flag
    expect(field5.get(5)).toBe(1); // trigger-source enum
    expect(field5.get(1) as number).toBeGreaterThanOrEqual(before);
    expect(field5.get(1) as number).toBeLessThanOrEqual(after);
  });

  it("mints a fresh random own message token (field 8) when none is passed explicitly", () => {
    const a = buildColdStartContinuation(KNOWN_VIDEO_ID, KNOWN_SESSION_TOKEN, "Summarise the video");
    const b = buildColdStartContinuation(KNOWN_VIDEO_ID, KNOWN_SESSION_TOKEN, "Summarise the video");
    expect(a).not.toBe(b);
  });
});
