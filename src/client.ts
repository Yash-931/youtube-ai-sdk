import { buildAuthorizationHeader } from "./auth/sapisidhash.js";
import { SessionExpiredError } from "./errors.js";
import { DEFAULT_CLIENT_VERSION, DEFAULT_USER_AGENT } from "./protocol/clientContext.js";
import { parseCookieHeader } from "./protocol/cookies.js";
import { resolveVideoId } from "./protocol/videoId.js";
import { ChatSession, type SerializedSession } from "./session.js";
import { GET_PANEL_URL, getText, postGzipJson } from "./transport/http.js";

export interface LocaleOptions {
  /** UI/content language, e.g. "en-US". Defaults to "en-US". */
  hl?: string;
  /** Geolocation country code, e.g. "US". Defaults to "US". */
  gl?: string;
}

export interface YouTubeAIOptions {
  /** The full `Cookie` header string from an authenticated YouTube
   * session. The only required input — everything else is derived
   * automatically. Expires after a while; see SessionExpiredError. */
  cookieHeader: string;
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

/** Holds a YouTube session's credentials and opens per-video chat
 * sessions. One instance is enough for any number of videos/sessions. */
export class YouTubeAI {
  /** @internal */
  readonly cookies: ReadonlyMap<string, string>;
  private readonly cookieHeader: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly locale: LocaleOptions;
  private userSessionIdPromise: Promise<string> | null = null;

  constructor(options: YouTubeAIOptions) {
    this.cookieHeader = options.cookieHeader;
    this.cookies = parseCookieHeader(options.cookieHeader);
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.maxRetries = options.maxRetries ?? 2;
    this.locale = options.locale ?? {};
  }

  /** Opens a conversation for a video. Accepts a bare video id or a full
   * YouTube URL (watch/youtu.be/embed/shorts/live). */
  session(videoIdOrUrl: string, options: SessionOptions = {}): ChatSession {
    const videoId = resolveVideoId(videoIdOrUrl);
    return new ChatSession(this, videoId, { locale: options.locale ?? this.locale });
  }

  /** Reconstructs a session from ChatSession.serialize() — e.g. after
   * restoring a conversation from storage across a process restart. */
  resumeSession(serialized: SerializedSession, options: SessionOptions = {}): ChatSession {
    return new ChatSession(this, serialized.videoId, {
      locale: options.locale ?? this.locale,
      initialState: serialized,
    });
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
    const html = await getText(
      `https://www.youtube.com/watch?v=${videoId}`,
      { Cookie: this.cookieHeader, "User-Agent": DEFAULT_USER_AGENT },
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
      cookie: this.cookieHeader,
      authorization: buildAuthorizationHeader(this.cookies, userSessionId),
    };
  }

  /** @internal */
  async callGetPanel(videoId: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
    const headers = await this.signedHeaders(videoId, signal);
    return postGzipJson(GET_PANEL_URL, headers, body, { timeoutMs: this.timeoutMs, maxRetries: this.maxRetries, signal });
  }
}
