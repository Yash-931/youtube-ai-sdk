# Known unknowns

« [back to index](index.md)

- **Continuation fields 5/8's exact semantics aren't confirmed** — only
  that *something* structurally plausible has to be present, not a
  specific real derivation. See
  [continuation-token.md](continuation-token.md). Lower priority since
  self-typed questions (the SDK's main path) never need these fields at
  all.
- **Unauthenticated/logged-out behavior is untested** — out of scope,
  since the SDK's premise requires a real logged-in session.
- **The feedback mechanism** (`POST .../youtubei/v1/feedback` with a
  single-use `feedbackToken` embedded in each answer) was observed but
  isn't implemented — thumbs up/down isn't part of the SDK's scope.
- **`getTranscript()`'s endpoint hasn't been identified** — likely a
  different RPC entirely (`get_transcript`, or part of the `next`/`player`
  responses), not this panel. Deferred; see
  [../architecture.md](../architecture.md#roadmap--explicitly-out-of-scope-for-v1).
