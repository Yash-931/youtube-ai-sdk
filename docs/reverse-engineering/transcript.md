# The transcript panel

« [back to index](index.md)

`getTranscript()` talks to the exact same endpoint as Ask AI
(`POST /youtubei/v1/get_panel`), but it's a different, unrelated panel
with its own, much simpler request shape — no `continuation` envelope, no
session state, and (the headline finding) **no authentication at all**.

## The classic endpoint is dead

The old direct approach — reading `baseUrl` out of
`ytInitialPlayerResponse.captions...captionTracks` and `GET`-ing it
directly — now returns HTTP 200 with an empty body, with or without a
valid session's cookies replayed. That caption-track URL shape appears to
be retired for this kind of out-of-band access; the modern web client
gets transcripts through an engagement panel instead.

## Request shape

```json
{
  "context": { "client": { "hl": "...", "gl": "...", ... } },
  "panelId": "PAmodern_transcript_view",
  "params": "<base64url-percent-padded protobuf, see below>"
}
```

The easy trap here: Ask AI's own `get_panel` requests carry a single
`continuation` field (see [continuation-token.md](continuation-token.md))
that *contains* a panel identifier and a payload, both wrapped together.
Transcript requests instead send `panelId` and `params` as two **separate,
unwrapped** top-level fields — there's no outer envelope at all. Sending a
transcript token as a `continuation` value (the Ask-AI-shaped guess) gets
a generic `400 Request contains an invalid argument`, with no indication
of what's actually wrong; getting the field names right is the whole fix.

### `params` encoding

A single protobuf field, number 149, wrapping a tiny message:

| Field # | Wire type | Meaning |
|---|---|---|
| 149 (outer) | bytes | wraps the message below |
| 1 (inner) | bytes | the video id |
| 3 (inner) | varint | constant `1` in every sample |

That's base64url-encoded with `=` padding escaped to `%3D` — the same
`base64UrlPercentPad` scheme used for the Ask AI continuation, just
applied once here instead of twice. No session id, no timestamp, no
nonce: the same `params` value for a given video id, every time, for
every caller. Confirmed by deriving it purely from the formula (no page
load, no scraping) and getting byte-identical output to a value pulled
live from a real browser's request.

## No authentication needed — confirmed several ways

This was the opposite of the expectation going in (Ask AI needs a fully
authenticated, SAPISIDHASH-signed request). For the transcript panel:

- A request sent with **zero cookies and no `X-Goog-Visitor-Id` header at
  all** still returns `200` with a full transcript — YouTube just assigns
  a fresh anonymous visitor identity server-side on the fly.
- `responseContext.mainAppWebResponseContext.loggedOut` comes back `true`,
  and the request succeeds anyway — contrast with Ask AI, where the same
  flag is exactly what the SDK checks to throw `SessionExpiredError`.
- `context.client` can be the SDK's existing minimal template (no
  `visitorData`, no device/ad-signal boilerplate) — the same finding as
  Ask AI's `context.client`, just for a panel that turns out not to need
  identity at all, not just not needing a *specific* identity.

This is why `getTranscript()` is the one method on `YouTubeAI` that works
with no `cookieHeader` passed to the constructor at all.

## Response shape

The transcript lives several renderers deep in the panel response:

```
content
  .engagementPanelSectionListRenderer
  .content.sectionListRenderer.contents[]      // one per transcript "section"
    .itemSectionRenderer.contents[]            // one per line
      .macroMarkersPanelItemViewModel
        .item.timelineItemViewModel
          .contentItems[].transcriptSegmentViewModel.simpleText   // the line's text
        .onTap.innertubeCommand.watchEndpoint.startTimeSeconds    // precise float offset
```

Only `simpleText` and `startTimeSeconds` are kept — no explicit segment
*duration* is exposed by this panel (only start offsets), and only the
video's default caption track comes back; there's no language/translation
selector wired into the minimal `params` shape above. See
[open-questions.md](open-questions.md).
