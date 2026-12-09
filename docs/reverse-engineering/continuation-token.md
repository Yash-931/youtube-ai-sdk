# The continuation token

« [back to index](index.md)

`continuation` is base64url text that itself wraps a *second*,
separately base64url-encoded protobuf message — protobuf inside protobuf,
each layer independently encoded. There's no public `.proto` schema for
this; every field number's meaning below was inferred by diffing decoded
bytes across requests that differed in one known way (a different video,
a different question, a fresh session) and confirmed by constructing a
request with a changed value and checking the server's response still
made sense.

## Outer envelope

Shared by every continuation token on the site, not specific to Ask AI:

| Field # | Wire type | Meaning |
|---|---|---|
| 2 | bytes | literal string `"PAyouchat"` — routes to the Ask AI/YouChat handler |
| 3 | bytes | the base64url-encoded inner message below |

## Inner message

The Ask-AI-specific payload:

| Field # | Wire type | Meaning | Present when |
|---|---|---|---|
| 1 | varint | constant `1` in every sample | always |
| 2 | bytes | the video id | always |
| 3 | bytes | the prompt/question text, embedded directly | only when replaying a server-given prompt (cold-start, or a suggested chip) |
| 4 | bytes | opaque ~26-char token — a per-conversation session id | always |
| 5 | message | nested sub-message (timestamp, an "is cold start" flag, a trigger-source enum) | only alongside field 3 |
| 8 | bytes | opaque ~26-char token, varies per request — a per-turn nonce | only alongside field 3 |
| 20 | bytes, repeated | sibling suggested-question texts | only when replaying a chip "by index" |

## Two shapes, depending on where the question came from

Not on some hidden client-side encoder — just which of these two cases
applies:

- **Replaying a server-given prompt** (the cold-start's canned
  `"Summarise the video"`, or a suggested chip): the full continuation
  (fields `1,2,3,4,5,8`) is exactly what an earlier server response handed
  back — the client echoes it verbatim rather than constructing it.
- **A question the user actually typed**: the continuation collapses to
  just `{1: 1, 2: videoId, 4: sessionId}` — the same minimal,
  session-constant token every time. The real content (the question text,
  the conversation chaining) moves entirely into plaintext `formData`:
  `userInputText` and `previousClientMessageId` (see
  [endpoint-and-request.md](endpoint-and-request.md)).

This is the key simplification the SDK relies on: **a freely-typed
question needs no protobuf construction at all** for the follow-up case,
and only the cold-start case needs the fuller shape — and even that only
needs plausible-looking values for fields 5/8, not a specific real
derivation (confirmed: a self-chosen timestamp + random bytes works
identically to whatever a real browser generates there).

## The session id (field 4) isn't validated by origin

The big open question going in was whether field 4 had to come from a real
browser page load. Testing a self-generated, random, never-seen-by-a-browser
value against the real API resolved it:

- A **fabricated** session id isn't rejected — the server still answers.
- But it **does** gate what the model knows: a cold-start call is what
  populates the server's per-video grounding cache under that exact
  session id. A session id nobody ever "opened" a conversation with has
  nothing cached under it, so the model falls back to **general-knowledge
  answers that aren't actually about the video** — which looks identical
  to a normal successful answer from the client's point of view. This is
  why the SDK always drives a cold-start (`summarize()`, or the first
  `ask()`) before any follow-up on a fresh session, rather than jumping
  straight to a follow-up-shaped request with a brand-new session id.

Confirmed end-to-end: a fully self-bootstrapped session (self-chosen
session id, self-signed `authorization` header — see
[authentication.md](authentication.md) — no browser-issued token
anywhere) produces a cold-start answer with specific, correctly timestamped
video content, and a chained follow-up that correctly resolves context
from the first turn — not just single-shot grounding.
