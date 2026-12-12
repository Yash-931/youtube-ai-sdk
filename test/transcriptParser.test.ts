import { describe, expect, it } from "vitest";
import { TranscriptUnavailableError } from "../src/errors.js";
import { parseTranscriptResponse } from "../src/protocol/transcriptParser.js";

function segmentEntry(text: string, startTimeSeconds: number) {
  return {
    macroMarkersPanelItemViewModel: {
      item: {
        timelineItemViewModel: {
          contentItems: [{ transcriptSegmentViewModel: { simpleText: text } }],
        },
      },
      onTap: { innertubeCommand: { watchEndpoint: { startTimeSeconds } } },
    },
  };
}

function wrapSections(sections: unknown[]) {
  return {
    content: {
      engagementPanelSectionListRenderer: {
        content: { sectionListRenderer: { contents: sections } },
      },
    },
  };
}

describe("parseTranscriptResponse", () => {
  it("flattens segments across multiple sections, in order", () => {
    const response = wrapSections([
      { itemSectionRenderer: { contents: [segmentEntry("Hello", 0), segmentEntry("world.", 1.5)] } },
      { itemSectionRenderer: { contents: [segmentEntry("Second section.", 10)] } },
    ]);

    expect(parseTranscriptResponse(response)).toEqual([
      { text: "Hello", startTimeSeconds: 0 },
      { text: "world.", startTimeSeconds: 1.5 },
      { text: "Second section.", startTimeSeconds: 10 },
    ]);
  });

  it("skips entries missing contentItems or a startTimeSeconds", () => {
    const malformed = { macroMarkersPanelItemViewModel: { item: {}, onTap: {} } };
    const response = wrapSections([{ itemSectionRenderer: { contents: [malformed, segmentEntry("Kept.", 2)] } }]);

    expect(parseTranscriptResponse(response)).toEqual([{ text: "Kept.", startTimeSeconds: 2 }]);
  });

  it("throws TranscriptUnavailableError when the panel shape is missing entirely", () => {
    expect(() => parseTranscriptResponse({ content: {} })).toThrow(TranscriptUnavailableError);
  });

  it("throws TranscriptUnavailableError when no segments were found, with the raw response as cause", () => {
    const response = wrapSections([{ itemSectionRenderer: { contents: [] } }]);
    try {
      parseTranscriptResponse(response);
      expect.fail("expected to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(TranscriptUnavailableError);
      expect((error as Error).cause).toBe(response);
    }
  });
});
