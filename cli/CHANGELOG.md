# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Covers this CLI package only — see [../CHANGELOG.md](../CHANGELOG.md)
for the SDK's own history.

## [Unreleased]

## [1.0.0] - 2026-12-13

### Added

- `yt-ai summarize <url>`, `yt-ai ask <url> "<question>"`,
  `yt-ai history <url>` — thin wrappers over the SDK, with conversations
  persisted across invocations via `~/.youtube-ai-sdk/sessions/<videoId>.json`.
- `yt-ai transcript <url>` — needs no `YOUTUBE_COOKIE_HEADER`, unlike
  every other command.
- `--output`/`-o <path>` on `transcript`, to save it to a file instead of
  printing it; `--json` on every command for structured output.
