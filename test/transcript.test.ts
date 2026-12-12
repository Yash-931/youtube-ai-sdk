import { describe, expect, it } from "vitest";
import { formatTranscript } from "../src/util/transcript.js";
import type { TranscriptSegment } from "../src/protocol/transcriptParser.js";

const SEGMENTS: TranscriptSegment[] = [
  { text: "Hello world.", startTimeSeconds: 5 },
  { text: "Second line.", startTimeSeconds: 65 },
  { text: "Third line.", startTimeSeconds: 3725 },
];

describe("formatTranscript", () => {
  it("defaults to timestamped text lines, with h:mm:ss once past an hour", () => {
    expect(formatTranscript(SEGMENTS)).toBe(
      ["[0:05] Hello world.", "[1:05] Second line.", "[1:02:05] Third line."].join("\n"),
    );
  });

  it("renders JSON when asked", () => {
    expect(formatTranscript(SEGMENTS, "json")).toBe(JSON.stringify(SEGMENTS, null, 2));
  });
});
