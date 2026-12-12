import { describe, expect, it } from "vitest";
import { buildTranscriptPanelParams } from "../src/protocol/transcriptPanel.js";

describe("buildTranscriptPanelParams", () => {
  it("matches a real captured token for a known video id", () => {
    // Captured live from YouTube's own web client (an unauthenticated get_panel
    // request for "PAmodern_transcript_view"); this value isn't session- or
    // account-specific, so it's safe to pin here.
    expect(buildTranscriptPanelParams("rpqy1-5tq6M")).toBe("qgkPCgtycHF5MS01dHE2TRgB");
  });

  it("produces a different token for a different video id", () => {
    expect(buildTranscriptPanelParams("dQw4w9WgXcQ")).not.toBe(buildTranscriptPanelParams("rpqy1-5tq6M"));
  });
});
