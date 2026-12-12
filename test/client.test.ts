import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/transport/http.js", () => ({
  GET_PANEL_URL: "https://www.youtube.com/youtubei/v1/get_panel?prettyPrint=false",
  getText: vi.fn(),
  postGzipJson: vi.fn(),
}));

vi.mock("node:fs/promises", () => ({ writeFile: vi.fn() }));

import { writeFile } from "node:fs/promises";
import { buildAuthorizationHeader } from "../src/auth/sapisidhash.js";
import { YouTubeAI } from "../src/client.js";
import { AuthenticationError, SessionExpiredError } from "../src/errors.js";
import { parseCookieHeader } from "../src/protocol/cookies.js";
import { getText, postGzipJson } from "../src/transport/http.js";

const COOKIE_HEADER = "SAPISID=sapisid-value; __Secure-1PAPISID=p1-value; __Secure-3PAPISID=p3-value";
const VIDEO_ID = "wTg5tqkScxU";

function transcriptPanelResponse(text: string, startTimeSeconds: number) {
  return {
    content: {
      engagementPanelSectionListRenderer: {
        content: {
          sectionListRenderer: {
            contents: [
              {
                itemSectionRenderer: {
                  contents: [
                    {
                      macroMarkersPanelItemViewModel: {
                        item: {
                          timelineItemViewModel: {
                            contentItems: [{ transcriptSegmentViewModel: { simpleText: text } }],
                          },
                        },
                        onTap: { innertubeCommand: { watchEndpoint: { startTimeSeconds } } },
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    },
  };
}

describe("YouTubeAI", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("bootstraps USER_SESSION_ID via a plain GET, then signs the panel request with it", async () => {
    vi.useFakeTimers();
    const now = new Date("2026-01-01T00:00:00Z");
    vi.setSystemTime(now);

    vi.mocked(getText).mockResolvedValue('... "USER_SESSION_ID":"abc123" ...');
    vi.mocked(postGzipJson).mockResolvedValue({ ok: true });

    const client = new YouTubeAI({ cookieHeader: COOKIE_HEADER });
    const result = await client.callGetPanel(VIDEO_ID, { some: "body" });

    expect(result).toEqual({ ok: true });
    expect(postGzipJson).toHaveBeenCalledTimes(1);

    const [url, headers, body] = vi.mocked(postGzipJson).mock.calls[0]!;
    expect(url).toBe("https://www.youtube.com/youtubei/v1/get_panel?prettyPrint=false");
    expect(body).toEqual({ some: "body" });
    expect((headers as Record<string, string>).cookie).toBe(COOKIE_HEADER);

    const expectedAuth = buildAuthorizationHeader(parseCookieHeader(COOKIE_HEADER), "abc123", now.getTime());
    expect((headers as Record<string, string>).authorization).toBe(expectedAuth);
  });

  it("caches USER_SESSION_ID across calls — only one bootstrap GET for two panel calls", async () => {
    vi.mocked(getText).mockResolvedValue('"USER_SESSION_ID":"abc123"');
    vi.mocked(postGzipJson).mockResolvedValue({ ok: true });

    const client = new YouTubeAI({ cookieHeader: COOKIE_HEADER });
    await client.callGetPanel(VIDEO_ID, {});
    await client.callGetPanel(VIDEO_ID, {});

    expect(getText).toHaveBeenCalledTimes(1);
    expect(postGzipJson).toHaveBeenCalledTimes(2);
  });

  it("throws SessionExpiredError when USER_SESSION_ID isn't found on the page", async () => {
    vi.mocked(getText).mockResolvedValue("<html>no ytcfg data here</html>");

    const client = new YouTubeAI({ cookieHeader: COOKIE_HEADER });
    await expect(client.callGetPanel(VIDEO_ID, {})).rejects.toThrow(SessionExpiredError);
    expect(postGzipJson).not.toHaveBeenCalled();
  });

  it("retries the USER_SESSION_ID bootstrap on the next call after a failure", async () => {
    vi.mocked(getText)
      .mockResolvedValueOnce("<html>no ytcfg data here</html>")
      .mockResolvedValueOnce('"USER_SESSION_ID":"abc123"');
    vi.mocked(postGzipJson).mockResolvedValue({ ok: true });

    const client = new YouTubeAI({ cookieHeader: COOKIE_HEADER });
    await expect(client.callGetPanel(VIDEO_ID, {})).rejects.toThrow(SessionExpiredError);
    const result = await client.callGetPanel(VIDEO_ID, {});

    expect(result).toEqual({ ok: true });
    expect(getText).toHaveBeenCalledTimes(2); // didn't get stuck on the failed cached promise
  });

  it("passes timeoutMs/maxRetries/signal through to both the bootstrap GET and the panel POST", async () => {
    vi.mocked(getText).mockResolvedValue('"USER_SESSION_ID":"abc123"');
    vi.mocked(postGzipJson).mockResolvedValue({ ok: true });

    const client = new YouTubeAI({ cookieHeader: COOKIE_HEADER, timeoutMs: 5000, maxRetries: 0 });
    const controller = new AbortController();
    await client.callGetPanel(VIDEO_ID, {}, controller.signal);

    const [, , getTextOptions] = vi.mocked(getText).mock.calls[0]!;
    expect(getTextOptions).toEqual({ timeoutMs: 5000, maxRetries: 0, signal: controller.signal });

    const [, , , postOptions] = vi.mocked(postGzipJson).mock.calls[0]!;
    expect(postOptions).toEqual({ timeoutMs: 5000, maxRetries: 0, signal: controller.signal });
  });

  it("throws AuthenticationError from session() when no cookieHeader was given", () => {
    const client = new YouTubeAI();
    expect(() => client.session(VIDEO_ID)).toThrow(AuthenticationError);
  });

  it("getTranscript() works with no cookieHeader and never bootstraps USER_SESSION_ID", async () => {
    vi.mocked(postGzipJson).mockResolvedValue(transcriptPanelResponse("Hello world.", 1.5));

    const client = new YouTubeAI();
    const result = await client.getTranscript(VIDEO_ID);

    expect(result).toEqual([{ text: "Hello world.", startTimeSeconds: 1.5 }]);
    expect(getText).not.toHaveBeenCalled();

    const [url, headers, body] = vi.mocked(postGzipJson).mock.calls[0]!;
    expect(url).toBe("https://www.youtube.com/youtubei/v1/get_panel?prettyPrint=false");
    expect((headers as Record<string, string>).cookie).toBeUndefined();
    expect((headers as Record<string, string>).authorization).toBeUndefined();
    expect(body).toMatchObject({ panelId: "PAmodern_transcript_view" });
    expect((body as Record<string, unknown>).params).toBeTypeOf("string");
  });

  it("saveTranscript() writes the formatted transcript to a file and returns the segments", async () => {
    vi.mocked(postGzipJson).mockResolvedValue(transcriptPanelResponse("Hello world.", 65));

    const client = new YouTubeAI();
    const result = await client.saveTranscript(VIDEO_ID, "/tmp/out.txt");

    expect(result).toEqual([{ text: "Hello world.", startTimeSeconds: 65 }]);
    expect(writeFile).toHaveBeenCalledWith("/tmp/out.txt", "[1:05] Hello world.\n");
  });

  it("saveTranscript() writes JSON when format is 'json'", async () => {
    vi.mocked(postGzipJson).mockResolvedValue(transcriptPanelResponse("Hello world.", 65));

    const client = new YouTubeAI();
    await client.saveTranscript(VIDEO_ID, "/tmp/out.json", { format: "json" });

    const [path, content] = vi.mocked(writeFile).mock.calls[0]!;
    expect(path).toBe("/tmp/out.json");
    expect(JSON.parse((content as string).trim())).toEqual([{ text: "Hello world.", startTimeSeconds: 65 }]);
  });
});
