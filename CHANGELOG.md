# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Since this talks to an undocumented, unversioned internal API, a patch
release can land here specifically *because* YouTube changed something —
check this file first if something that used to work stops working.

## [Unreleased]

### Added

- Core API: `YouTubeAI`, `session()`, `summarize()`, `ask()`,
  `followUp()`, `getSuggestions()`.
- Video identifier resolution from a bare id or any common YouTube URL
  shape (`resolveVideoId()`).
- Per-request timeouts, `AbortSignal` cancellation, and retry-with-backoff
  for transient failures (`timeoutMs`, `maxRetries`, `{ signal }`).
- Typed errors (`AuthenticationError`, `SessionExpiredError`,
  `AskAIUnavailableError`, `InvalidVideoIdentifierError`,
  `NoActiveTurnError`, `HttpError`, `TimeoutError`), with the raw response
  attached as `.cause` where available.
- Conversation history (`getHistory()`) and session
  serialization/resume (`serialize()` / `resumeSession()`).
- `AskResult.plainText` (markdown stripped) and ready-to-use citation
  URLs.
- Locale options (`hl`/`gl`), client-wide or per-session.
