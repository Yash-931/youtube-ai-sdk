import { describe, expect, it } from "vitest";
import { AskAIUnavailableError, SessionExpiredError } from "../src/errors.js";
import { parseAskResponse } from "../src/protocol/responseParser.js";

function wrapAnswer(youChatItemViewModel: unknown, extraContents: unknown[] = []) {
  return {
    responseContext: {},
    onResponseReceivedCommand: {
      listMutationCommand: {
        operations: {
          operations: [
            {
              insertItemSectionContent: {
                contents: [{ youChatItemViewModel }, ...extraContents],
              },
            },
          ],
        },
      },
    },
  };
}

describe("parseAskResponse", () => {
  it("extracts answer text, citations, and the client message id", () => {
    const response = wrapAnswer({
      id: "youchat-123",
      text: {
        content: "The answer is 42.",
        commandRuns: [
          {
            startIndex: 4,
            length: 6,
            onTap: { innertubeCommand: { watchEndpoint: { videoId: "abc", startTimeSeconds: 90 } } },
          },
        ],
      },
    });

    const result = parseAskResponse(response);
    expect(result.text).toBe("The answer is 42.");
    expect(result.clientMessageId).toBe("youchat-123");
    expect(result.citations).toEqual([
      {
        startIndex: 4,
        length: 6,
        videoId: "abc",
        startTimeSeconds: 90,
        url: "https://www.youtube.com/watch?v=abc&t=90s",
      },
    ]);
  });

  it("strips light markdown into plainText", () => {
    const response = wrapAnswer({
      id: "youchat-1",
      text: { content: "**Bold** and _italic_ and `code` and [a link](https://example.com)." },
    });

    const result = parseAskResponse(response);
    expect(result.plainText).toBe("Bold and italic and code and a link.");
  });

  it("extracts suggestions from a sibling chip item", () => {
    const response = wrapAnswer({ id: "youchat-1", text: { content: "answer" } }, [
      {
        youChatItemViewModel: {
          chipsData: { chipData: [{ id: "c1", text: { content: "Why?" }, continuation: "tok" }] },
        },
      },
    ]);

    const result = parseAskResponse(response);
    expect(result.suggestions).toEqual([{ id: "c1", text: "Why?", continuation: "tok" }]);
  });

  it("extracts web-grounded sources from a sibling webData item", () => {
    const response = wrapAnswer({ id: "youchat-1", text: { content: "answer" } }, [
      {
        youChatItemViewModel: {
          webData: {
            sourcesShelf: {
              horizontalShelfViewModel: {
                items: [
                  {
                    lockupViewModel: {
                      metadata: {
                        lockupMetadataViewModel: {
                          title: { content: "Example page" },
                          attribution: { attributionViewModel: { text: { content: "example.com" } } },
                        },
                      },
                      commandContext: { onTap: { innertubeCommand: { urlEndpoint: { url: "https://example.com" } } } },
                    },
                  },
                ],
              },
            },
          },
        },
      },
    ]);

    const result = parseAskResponse(response);
    expect(result.sources).toEqual([{ title: "Example page", domain: "example.com", url: "https://example.com" }]);
  });

  it("throws SessionExpiredError when the account shows as logged out", () => {
    const response = { responseContext: { mainAppWebResponseContext: { loggedOut: true } } };
    expect(() => parseAskResponse(response)).toThrow(SessionExpiredError);
  });

  it("throws AskAIUnavailableError for the generic degraded-answer text", () => {
    const response = wrapAnswer({ id: "youchat-1", text: { content: "Something went wrong. Please try again." } });
    expect(() => parseAskResponse(response)).toThrow(AskAIUnavailableError);
  });

  it("throws AskAIUnavailableError when no answer content is found", () => {
    expect(() => parseAskResponse({})).toThrow(AskAIUnavailableError);
  });
});
