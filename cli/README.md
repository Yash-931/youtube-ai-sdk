# youtube-ai-sdk-cli

Command-line interface for [youtube-ai-sdk](https://github.com/Yash-931/youtube-ai-sdk) — summarize and ask questions about YouTube videos from the terminal.

> **Unofficial.** This is a thin wrapper over `youtube-ai-sdk`, which talks
> to an internal YouTube endpoint, not a published/public API. See the
> [SDK's README](https://github.com/Yash-931/youtube-ai-sdk#readme) for the
> full disclaimer and how it works.

## Install

```sh
npm install -g youtube-ai-sdk-cli
```

## Setup

`transcript` needs no setup — it works anonymously. `summarize`/`ask`/
`history` need `YOUTUBE_COOKIE_HEADER` set to your YouTube session's
`Cookie` header — see the
[SDK README](https://github.com/Yash-931/youtube-ai-sdk#readme) for how to
copy it from DevTools:

```sh
export YOUTUBE_COOKIE_HEADER="..."
```

## Usage

```sh
yt-ai summarize <url>
yt-ai ask <url> "What's the main argument here?"
yt-ai ask <url> "Can you say more about that?"    # continues the same conversation
yt-ai ask <url> "Something unrelated" --new       # starts a fresh conversation instead
yt-ai history <url>                               # shows everything asked so far
yt-ai transcript <url>                            # no cookie needed
yt-ai transcript <url> -o transcript.txt          # save it to a file instead of printing it
yt-ai transcript <url> --json -o transcript.json  # ...as structured JSON
```

Add `--json` to any command to get the full structured result (citations,
suggestions, sources, or transcript segments) instead of plain text —
useful for piping into other tools.

## How conversations persist between runs

Each `yt-ai` invocation is a separate process, so there's no in-memory
session to carry a conversation across commands. Instead, `ask` saves the
session's state (via the SDK's `serialize()`) to
`~/.youtube-ai-sdk/sessions/<videoId>.json` after every call, and loads it
back (via `resumeSession()`) on the next call for that same video — so a
second `ask` on the same video is a real follow-up, not a new conversation.
Pass `--new` to start over.

## Development

This package lives alongside the SDK in the same repo and depends on it via
a local `file:` reference during development (`"youtube-ai-sdk": "file:.."`
in `package.json`) — there's no real npm workspace set up between them, so
running `npm install` here links directly to the parent folder. Before an
actual release of this package, that dependency needs to be swapped for a
real published version range (e.g. `"^1.0.0"`).

```sh
npm install
npm run typecheck
npm test
npm run build
node dist/cli.js --help
```
