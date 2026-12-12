import { writeFile } from "node:fs/promises";
import { buildAuthorizationHeader } from "./auth/sapisidhash.js";
import { AuthenticationError, SessionExpiredError } from "./errors.js";
import { DEFAULT_CLIENT_VERSION, DEFAULT_USER_AGENT } from "./protocol/clientContext.js";
import { parseCookieHeader } from "./protocol/cookies.js";
import { buildTranscriptRequest } from "./protocol/requestBuilder.js";
import { parseTranscriptResponse, type TranscriptSegment } from "./protocol/transcriptParser.js";
import { resolveVideoId } from "./protocol/videoId.js";
import { ChatSession, type SerializedSession } from "./session.js";
import { GET_PANEL_URL, getText, postGzipJson } from "./transport/http.js";
import { formatTranscript, type TranscriptFormat } from "./util/transcript.js";

export interface LocaleOptions {
  /** UI/content language, e.g. "en-US". Defaults to "en-US". */
  hl?: string;
  /** Geolocation country code, e.g. "US". Defaults to "US". */
  gl?: string;
}

export interface YouTubeAIOptions {
  /** The full `Cookie` header string from an authenticated YouTube
   * session. Required for session()/ask()/summarize() — everything else
   * about signing requests is derived automatically. Not needed for
   * getTranscript(), which works anonymously. Expires after a while;
   * see SessionExpiredError. */
  cookieHeader?: string;
  /** Default per-request timeout in ms. Defaults to 30000. */
  timeoutMs?: number;
  /** Default retry attempts for transient (5xx/timeout/network) failures. Defaults to 2. */
  maxRetries?: number;
  /** Default language/region for new sessions. Overridable per session. */
  locale?: LocaleOptions;
}

export interface SessionOptions {
  /** Overrides the client's default locale for this session only. */
  locale?: LocaleOptions;
}

export interface TranscriptOptions {
  /** Cancels this call in flight. */
  signal?: AbortSignal;
}

export interface SaveTranscriptOptions extends TranscriptOptions {
  /** "text" (timestamped lines, the default) or "json". */
  format?: TranscriptFormat;
}

/** Holds a YouTube session's credentials and opens per-video chat
 * sessions. One instance is enough for any number of videos/sessions.
 * cookieHeader may be omitted if all you need is getTranscript(). */
export class YouTubeAI {
  /** @internal */
  readonly cookies: ReadonlyMap<string, string>;
  private readonly cookieHeader: string | undefined;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly locale: LocaleOptions;
  private userSessionIdPromise: Promise<string> | null = null;

  constructor(options: YouTubeAIOptions = {}) {
    this.cookieHeader = options.cookieHeader;
    this.cookies = options.cookieHeader ? parseCookieHeader(options.cookieHeader) : new Map();
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.maxRetries = options.maxRetries ?? 2;
    this.locale = options.locale ?? {};
  }

  /** Opens a conversation for a video. Accepts a bare video id or a full
   * YouTube URL (watch/youtu.be/embed/shorts/live). Requires cookieHeader. */
  session(videoIdOrUrl: string, options: SessionOptions = {}): ChatSession {
    this.requireCookieHeader();
    const videoId = resolveVideoId(videoIdOrUrl);
    return new ChatSession(this, videoId, { locale: options.locale ?? this.locale });
  }

  /** Reconstructs a session from ChatSession.serialize() — e.g. after
   * restoring a conversation from storage across a process restart.
   * Requires cookieHeader. */
  resumeSession(serialized: SerializedSession, options: SessionOptions = {}): ChatSession {
    this.requireCookieHeader();
    return new ChatSession(this, serialized.videoId, {
      locale: options.locale ?? this.locale,
      initialState: serialized,
    });
  }

  /** Fetches a video's transcript. The only capability on this class
   * that works without a cookieHeader — YouTube serves it to logged-out
   * requests. Returns segments in the video's default caption language. */
  async getTranscript(videoIdOrUrl: string, options: TranscriptOptions = {}): Promise<TranscriptSegment[]> {
    const videoId = resolveVideoId(videoIdOrUrl);
    const body = buildTranscriptRequest({ videoId, clientContext: this.locale });
    const responseJson = await postGzipJson(GET_PANEL_URL, this.transcriptHeaders(videoId), body, {
      timeoutMs: this.timeoutMs,
      maxRetries: this.maxRetries,
      signal: options.signal,
    });
    return parseTranscriptResponse(responseJson);
  }

  /** Fetches a video's transcript and writes it to a file, as plain
   * timestamped lines or JSON (see `format`). Returns the segments too,
   * in case the caller wants both. No cookieHeader needed, like getTranscript(). */
  async saveTranscript(
    videoIdOrUrl: string,
    filePath: string,
    options: SaveTranscriptOptions = {},
  ): Promise<TranscriptSegment[]> {
    const segments = await this.getTranscript(videoIdOrUrl, options);
    await writeFile(filePath, formatTranscript(segments, options.format ?? "text") + "\n");
    return segments;
  }

  private requireCookieHeader(): string {
    if (!this.cookieHeader) {
      throw new AuthenticationError(
        "This operation requires a cookieHeader — pass one to the YouTubeAI constructor. " +
          "getTranscript() is the only method that works without one.",
      );
    }
    return this.cookieHeader;
  }

  private transcriptHeaders(videoId: string): Record<string, string> {
    return {
      "content-type": "application/json",
      "content-encoding": "gzip",
      accept: "*/*",
      origin: "https://www.youtube.com",
      "x-origin": "https://www.youtube.com",
      "x-youtube-client-name": "1",
      "x-youtube-client-version": DEFAULT_CLIENT_VERSION,
      "x-youtube-bootstrap-logged-in": "false",
      referer: `https://www.youtube.com/watch?v=${videoId}`,
      "user-agent": DEFAULT_USER_AGENT,
    };
  }

  /** @internal Derives and caches USER_SESSION_ID via a plain page GET,
   * cached for the lifetime of this client. The first caller to trigger
   * this bootstrap owns the signal for it; later callers share the
   * cached result regardless of their own signal. */
  private async getUserSessionId(videoId: string, signal: AbortSignal | undefined): Promise<string> {
    if (!this.userSessionIdPromise) {
      this.userSessionIdPromise = this.fetchUserSessionId(videoId, signal).catch((error: unknown) => {
        this.userSessionIdPromise = null; // allow a retry on the next call
        throw error;
      });
    }
    return this.userSessionIdPromise;
  }

  private async fetchUserSessionId(videoId: string, signal: AbortSignal | undefined): Promise<string> {
    const cookieHeader = this.requireCookieHeader();
    const html = await getText(
      `https://www.youtube.com/watch?v=${videoId}`,
      { Cookie: cookieHeader, "User-Agent": DEFAULT_USER_AGENT },
      { timeoutMs: this.timeoutMs, maxRetries: this.maxRetries, signal },
    );
    const match = html.match(/"USER_SESSION_ID":"([^"]+)"/);
    if (!match) {
      throw new SessionExpiredError(
        "Could not find USER_SESSION_ID on the page — the cookie header is likely expired or invalid.",
      );
    }
    return match[1]!;
  }

  private async signedHeaders(videoId: string, signal: AbortSignal | undefined): Promise<Record<string, string>> {
    const cookieHeader = this.requireCookieHeader();
    const userSessionId = await this.getUserSessionId(videoId, signal);
    return {
      "content-type": "application/json",
      "content-encoding": "gzip",
      accept: "*/*",
      origin: "https://www.youtube.com",
      "x-origin": "https://www.youtube.com",
      "x-youtube-client-name": "1",
      "x-youtube-client-version": DEFAULT_CLIENT_VERSION,
      "x-goog-authuser": "0",
      "x-youtube-bootstrap-logged-in": "true",
      referer: `https://www.youtube.com/watch?v=${videoId}`,
      "user-agent": DEFAULT_USER_AGENT,
      cookie: cookieHeader,
      authorization: buildAuthorizationHeader(this.cookies, userSessionId),
    };
  }

  /** @internal */
  async callGetPanel(videoId: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
    const headers = await this.signedHeaders(videoId, signal);
    return postGzipJson(GET_PANEL_URL, headers, body, { timeoutMs: this.timeoutMs, maxRetries: this.maxRetries, signal });
  }
}
