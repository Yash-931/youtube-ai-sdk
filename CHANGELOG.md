# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Since this talks to an undocumented, unversioned internal API, a patch
release can land here specifically *because* YouTube changed something —
check this file first if something that used to work stops working.

## [Unreleased]

## [1.0.0] - 2026-12-12

### Added

- Core API: `YouTubeAI`, `session()`, `summarize()`, `ask()`,
  `followUp()`, `getSuggestions()`.
- Video identifier resolution from a bare id or any common YouTube URL
  shape (`resolveVideoId()`).
- Per-request timeouts, `AbortSignal` cancellation, and retry-with-backoff
  for transient failures (`timeoutMs`, `maxRetries`, `{ signal }`).
- Typed errors (`AuthenticationError`, `SessionExpiredError`,
  `AskAIUnavailableError`, `InvalidVideoIdentifierError`,
  `NoActiveTurnError`, `HttpError`, `TimeoutError`,
  `TranscriptUnavailableError`), with the raw response attached as
  `.cause` where available.
- Conversation history (`getHistory()`) and session
  serialization/resume (`serialize()` / `resumeSession()`).
- `AskResult.plainText` (markdown stripped) and ready-to-use citation
  URLs.
- Locale options (`hl`/`gl`), client-wide or per-session.
- `getTranscript()` — fetches a video's transcript via the same
  `get_panel` endpoint as Ask AI, but needs no `cookieHeader` at all; the
  only method on `YouTubeAI` that works unauthenticated.
- `saveTranscript()` and the standalone `formatTranscript()` helper, to
  write a transcript to disk as plain timestamped text or JSON.
- A companion CLI package, `youtube-ai-sdk-cli` (`yt-ai
  summarize`/`ask`/`history`/`transcript`, the last needing no cookie),
  living alongside this package in the same repo's `cli/` directory.
