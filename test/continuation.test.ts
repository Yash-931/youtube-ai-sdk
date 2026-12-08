import { describe, expect, it } from "vitest";
import { buildMinimalContinuation } from "../src/protocol/continuation.js";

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
