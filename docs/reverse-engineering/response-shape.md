# The response shape

« [back to index](index.md)

Top level:

```
{
  responseContext: {...},             // CSI/tracking boilerplate
  onResponseReceivedCommand: {
    listMutationCommand: {
      operations: { operations: [ ... ] }
    }
  }
}
```

The real content lives inside
`onResponseReceivedCommand.listMutationCommand.operations.operations[]`, as
a list of operations targeting named UI sections. The first request after
opening the panel often comes back as an empty ack (no `content` at all) —
a cheap "panel created" handshake before the real, LLM-backed answer
arrives in a later call.

## The answer item

```
youChatItemViewModel: {
  text: {
    content: "<markdown-ish text: \n\n paragraphs, **bold**, *italic*>",
    commandRuns: [  // inline links — timestamps into the video
      { startIndex, length, onTap: { innertubeCommand: { watchEndpoint: { videoId, startTimeSeconds } } } },
      ...
    ]
  },
  id: "youchat-<epoch-ms>"
}
```

`commandRuns` turn specific substrings (visually, a timestamp) into
clickable links that seek the video player — the SDK surfaces these as
`Citation[]`, each with a ready-to-use watch URL.

## Web-grounded answers

When a question needs information outside the video, the answer item
additionally carries a `webData.sourcesShelf` with title/domain/URL per
source — so Ask AI isn't purely video-grounded, it can fall back to a web
search and cite sources. Surfaced as `AskResult.sources`.

## Suggested questions

A sibling item carries `chipsData.chipData[]` — each chip has its own
`continuation` token (see [continuation-token.md](continuation-token.md))
that the real UI sends verbatim on click. The SDK surfaces the chip text
as `Suggestion[]` but doesn't use the chip's own continuation — it builds
its own follow-up request instead, which the findings in
[continuation-token.md](continuation-token.md) confirm works identically.

## What this maps to in the SDK

See `src/protocol/responseParser.ts` — it also classifies two "soft
failures" that come back as a normal HTTP 200 instead of an HTTP error:
an account that shows as logged out, and YouTube's own generic
degraded-answer text. See [open-questions.md](open-questions.md) and
[authentication.md](authentication.md) for why a logged-out response can
look identical to this from the outside.
