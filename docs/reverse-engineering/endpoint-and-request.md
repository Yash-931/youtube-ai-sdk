# The endpoint and request shape

« [back to index](index.md)

## The endpoint

```
POST https://www.youtube.com/youtubei/v1/get_panel?prettyPrint=false
```

Identified via the response's CSI tracking key `GetYouChatPanel_rid` — the
internal RPC name is **`GetYouChatPanel`**. It's one of many `youtubei/v1/*`
endpoints behind YouTube's "InnerTube" internal API, the same family used
for the rest of the website's own data fetching.

## Request body

```jsonc
{
  "context": {
    "client": { /* see "context.client" below */ },
    "user": { "lockedSafetyMode": false },
    "request": { "useSsl": true, "internalExperimentFlags": [], "consistencyTokenJars": [] }
  },
  "continuation": "<opaque token — see continuation-token.md>",
  "formData": {
    "inputComposerFormData": {
      "clientMessageId": "youchat-<unix-ms>",     // client-generated, echoed back as the answer's `id`
      "playerOffsetMs": "10000",                   // video playback position (ms) when asked
      "userInputText": "...",                      // only present for a self-typed question, plaintext
      "previousClientMessageId": "youchat-..."      // only present on a follow-up — the prior turn's id
    }
  }
}
```

The whole body is gzip-compressed before sending (`content-encoding: gzip`).
There's no plain `videoId` field at the top level — it's embedded inside
the opaque `continuation` token (see [continuation-token.md](continuation-token.md)).
The question text, when self-typed, is **not** hidden in any token at all
— it's a plain, readable `userInputText` string.

## `context.client`

A real browser sends a large boilerplate block here — screen size,
timezone, theme, ad-signal data, a visitor id, config hashes, and more.
Tested three progressively stripped-down versions against a live
cold-start request; **all three still returned fully video-grounded
answers**:

1. Dropping the three biggest opaque blobs (`configInfo`, `adSignalsInfo`,
   `clickTracking`) — worked.
2. Down to 9 fields — worked.
3. Down to 7 fields (`clientName`, `clientVersion`, `gl`, `hl`,
   `originalUrl`, `platform`, `userAgent`) — still worked, fully grounded.

**The server does not validate this boilerplate for `get_panel`.** The SDK
ships a hardcoded 7-field template rather than fetching or capturing a real
page load's config.

See also: [response-shape.md](response-shape.md) for what comes back,
[authentication.md](authentication.md) for the headers this request needs.
