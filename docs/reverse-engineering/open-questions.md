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
- **`getTranscript()` language/translation selection isn't implemented** —
  the `params` token used (see [transcript.md](transcript.md)) only
  encodes the video id, so the response is always the video's default
  caption track. A real browser's transcript panel has a language
  dropdown, so a richer `params`/`languageCode` shape likely exists;
  not reverse-engineered yet.
- **A separate `get_transcript` RPC exists but is unused** — the player
  response's `getTranscriptEndpoint.params` continuation decodes to a
  richer shape (track id, language code, translation language) that looks
  built for a dedicated `/youtubei/v1/get_transcript` endpoint. It wasn't
  pursued further once the simpler `get_panel`-based approach above was
  confirmed working and sufficient; may be worth revisiting if language
  selection is needed.
