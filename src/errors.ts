export class YouTubeAIError extends Error {
  constructor(message: string) {
    super(message);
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
 * enabled for this video). */
export class AskAIUnavailableError extends YouTubeAIError {
  constructor(message = "YouTube's Ask AI returned a generic/degraded response for this request.") {
    super(message);
  }
}

/** A non-200 HTTP response, or a response body that wasn't parseable
 * JSON at all. */
export class HttpError extends YouTubeAIError {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** ask()/followUp() called before any turn exists for the session. */
export class NoActiveTurnError extends YouTubeAIError {
  constructor(message = "followUp() requires an existing turn in this session — call ask() or summarize() first.") {
    super(message);
  }
}
