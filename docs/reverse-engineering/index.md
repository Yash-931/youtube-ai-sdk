# Reverse-engineering notes

This documents the internal, undocumented YouTube API this SDK talks to —
how it was found, what each piece means, and what's still unconfirmed. It's
the source of truth for "what YouTube actually does"; see
[../architecture.md](../architecture.md) for "how the SDK is built on top
of that."

This describes the live YouTube website as observed in December 2026.
YouTube can change this endpoint, its auth scheme, or its payload shapes at
any time without notice — none of this is a published, versioned API.

## Method

Everything here came from reading real network traffic out of an
authenticated browser session (DevTools → Network → "Copy as cURL," with
caching disabled so the `Cookie` header isn't silently dropped), decoding
the opaque pieces by hand, and — where static analysis wasn't enough —
reading YouTube's own minified client-side JavaScript to find the exact
function that builds a given value. No private documentation, leaked
source, or insider knowledge was involved; everything below is derivable
from what any browser already sends and receives.

No real cookie value, session value, or `authorization` header value is
reproduced anywhere in these docs or in the SDK's source — only field
names, structure, and the formulas that combine them. The example tokens
used (video ids, opaque session/turn ids) are not account credentials —
they're per-conversation values the SDK itself can mint, not secrets tied
to any account.

## Contents

| Doc | Covers |
|---|---|
| [endpoint-and-request.md](endpoint-and-request.md) | The endpoint, overall request body shape, and the `context.client` boilerplate-stripping findings |
| [continuation-token.md](continuation-token.md) | The protobuf-ish `continuation` token: field-by-field structure, the two request shapes, and the per-conversation session id findings |
| [authentication.md](authentication.md) | The SAPISIDHASH auth scheme, how it was cracked, `USER_SESSION_ID`, capture pitfalls, and credential lifetime |
| [response-shape.md](response-shape.md) | The response body: the answer item, citations, web-grounded sources, suggested questions |
| [transcript.md](transcript.md) | The transcript engagement panel: its `panelId`/`params` request shape (not a continuation), why it needs no authentication, and the response renderer tree |
| [open-questions.md](open-questions.md) | What's still unconfirmed or out of scope |
