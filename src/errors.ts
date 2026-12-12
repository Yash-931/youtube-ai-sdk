export class YouTubeAIError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** The given video identifier was neither a bare 11-character video id
 * nor a recognized YouTube URL shape. */
export class InvalidVideoIdentifierError extends YouTubeAIError {
  constructor(input: string) {
    super(`Could not resolve a video id from: "${input}"`);
  }
}

/** The cookie header is missing a cookie required to sign requests, or
 * was rejected outright. */
export class AuthenticationError extends YouTubeAIError {}

/** The cookie header parses fine, but the account shows as logged out
 * server-side. Session cookies expire after a while — prompt for a
 * fresh cookie header when this is thrown. */
export class SessionExpiredError extends YouTubeAIError {
  constructor(
    message = "The provided session cookies are no longer valid " +
      "(the account shows as logged out server-side). Supply a fresh cookie header.",
  ) {
    super(message);
  }
}

/** YouTube returned its generic degraded-answer text instead of a real
 * response, for a reason unrelated to authentication (e.g. Ask AI not
 * enabled for this video). `cause` carries the raw response, if any,
 * for debugging. */
export class AskAIUnavailableError extends YouTubeAIError {
  constructor(
    message = "YouTube's Ask AI returned a generic/degraded response for this request.",
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

/** A non-200 HTTP response, or a response body that wasn't parseable
 * JSON at all. `cause` carries the raw response body for debugging. */
export class HttpError extends YouTubeAIError {
  readonly status: number;

  constructor(status: number, message: string, options?: ErrorOptions) {
    super(message, options);
    this.status = status;
  }
}

/** A request did not complete within its configured timeout. Retried
 * like any other transient failure, up to the configured retry limit. */
export class TimeoutError extends YouTubeAIError {
  constructor(timeoutMs: number) {
    super(`Request timed out after ${timeoutMs}ms.`);
  }
}

/** ask()/followUp() called before any turn exists for the session. */
export class NoActiveTurnError extends YouTubeAIError {
  constructor(message = "followUp() requires an existing turn in this session — call ask() or summarize() first.") {
    super(message);
  }
}

/** getTranscript() found no transcript for the video — captions are
 * disabled, or the panel's response shape has changed. `cause` carries
 * the raw response for debugging. */
export class TranscriptUnavailableError extends YouTubeAIError {
  constructor(message = "No transcript is available for this video.", options?: ErrorOptions) {
    super(message, options);
  }
}
