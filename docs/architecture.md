# SDK architecture

This is the forward-looking design for the npm package itself — how the SDK
is put together, what it asks a developer for, and how data moves through
it. For the reverse-engineered protocol details this design is built on
(request/response shapes, the SAPISIDHASH formula, continuation token
encoding, etc.), see [reverse-engineering/](reverse-engineering/index.md) —
those docs are the source of truth for "what YouTube actually does"; this
one is the source of truth for "how the SDK is built on top of that."

## Scope and runtime target

Targets the capabilities listed in `CLAUDE.md`: `summarize()`, `ask()`,
`getSuggestions()`, `followUp()`, and `getTranscript()`.

**Node.js only, not browser-safe.** The whole auth scheme is built on a
real Google account's session cookies. Shipping that into a browser bundle
would mean exposing a user's live YouTube session to whatever page embeds
it, and a third-party page can't attach someone else's cookies to a
cross-origin fetch anyway. `engines.node` is set accordingly, and the
README says this plainly up front.

## What the developer provides

For `session()`/`ask()`/`summarize()`: **the YouTube session's cookie
header**, as a raw string copied from an authenticated browser (`SID`,
`HSID`, `SSID`, `SAPISID`, `__Secure-1PSID`/`3PSID`,
`__Secure-1PAPISID`/`3PAPISID`, `LOGIN_INFO`, etc. — the full set, not
just the `SAPISID`-family ones used in hashing).

```ts
const client = new YouTubeAI({ cookieHeader: "SID=...; SAPISID=...; ..." });
```

`getTranscript()` is the one exception — see
[its own section below](#gettranscript-needs-no-authentication). It works
on `new YouTubeAI()` with no `cookieHeader` at all; calling
`session()`/`resumeSession()` without one throws `AuthenticationError`
immediately, rather than failing confusingly on the first network call.

Nothing else is required up front for the authenticated capabilities:

- **`USER_SESSION_ID`** (the account-identity value the auth hash needs)
  is *not* a developer input. The client derives and caches it internally
  on first use, via one plain `GET` to a watch page — no SAPISIDHASH, no
  API call needed for that step, since it's inline in the page's `ytcfg`
  data. Confirmed live: matches the real value exactly.
- **The per-conversation session token** (continuation field 4) is also
  not a developer input — the SDK mints its own random one per
  `ChatSession`. Confirmed live that the server doesn't validate where it
  came from, only that the same value is reused consistently across a
  conversation's turns. (Easy to confuse with `USER_SESSION_ID` since both
  get called "session" in the protocol — they're unrelated: one is
  account-level and real, the other is conversation-level and
  self-chosen.)
- **`context.client`** (the request's device/browser/page-load metadata
  blob) is a static hardcoded template inside the SDK, not fetched or
  captured per session. Confirmed live that the server doesn't validate it
  for this endpoint — even a 7-field version with the device/screen/ad
  boilerplate entirely stripped out still returns fully video-grounded
  answers.
- A **video identifier**, per conversation — see below for the accepted
  forms.

## Public API surface

```ts
const client = new YouTubeAI({ cookieHeader });

const session = client.session(videoIdOrUrl);

await session.summarize();          // canned "Summarise the video" cold-start
await session.ask("question");      // cold-start if first turn, follow-up otherwise
await session.followUp("question"); // same mechanism as ask(), requires an existing turn
session.getSuggestions();           // reads chips off the last response, no network call
await session.getTranscript();      // works even on a cookieHeader-less client
```

`ask()` and `followUp()` are the same underlying mechanism: the session
already knows from its own state whether this is the first turn (needs the
full cold-start continuation shape, question text embedded in the token)
or a later one (minimal continuation + `previousClientMessageId`
chaining). Both names are exposed for call-site clarity; there's no second
code path behind them. `summarize()` is just `ask("Summarise the video")`
on a fresh session.

### Video identifier resolution

`session()` accepts either a bare video ID or a full URL:

```ts
client.session("wTg5tqkScxU")
client.session("https://www.youtube.com/watch?v=wTg5tqkScxU&t=42s")
client.session("https://youtu.be/wTg5tqkScxU")
```

A `resolveVideoId()` utility (pure parsing, no network/protocol concerns)
handles:

- `youtube.com/watch?v=ID` and `m.youtube.com/watch?v=ID`, including extra
  query params (`&t=`, `&list=`, etc.)
- `youtu.be/ID`
- `youtube.com/embed/ID`, `youtube-nocookie.com/embed/ID`
- `youtube.com/shorts/ID`
- `youtube.com/live/ID`
- A bare 11-character ID passed directly, validated against the expected
  shape

Anything that doesn't match throws `InvalidVideoIdentifierError` rather
than silently sending a malformed request.

### `getTranscript()` needs no authentication

Unlike every other capability here, `getTranscript()` talks to YouTube
completely anonymously — confirmed live (see
[reverse-engineering/transcript.md](reverse-engineering/transcript.md)):
no `cookieHeader`, no `USER_SESSION_ID` bootstrap, no `SAPISIDHASH`
signing, not even a visitor-id header. It still goes through the same
`get_panel` endpoint Ask AI uses, but with a different, unwrapped request
shape (`panelId` + `params` instead of `continuation`) that the server
happily answers for a logged-out caller.

```ts
const client = new YouTubeAI(); // no cookieHeader at all
const segments = await client.getTranscript("wTg5tqkScxU");
// [{ text: "...", startTimeSeconds: 12.4 }, ...]
```

`ChatSession.getTranscript()` is a thin convenience over the same call,
for when a session object is already in hand.

`saveTranscript(videoIdOrUrl, filePath, { format })` fetches the
transcript and writes it to disk (plain timestamped text, or `"json"`),
returning the segments too. `formatTranscript(segments, format)` — the
same formatting both use internally — is exported on its own for callers
who already have segments and just want the string, not a file write.
`ChatSession.saveTranscript(filePath, options)` mirrors `getTranscript()`'s
convenience split. The CLI's `yt-ai transcript <url> -o <path>` (see
[cli/](../cli/)) is a thin wrapper over this same method — no formatting
logic is duplicated between the two packages.

## Layers and data flow

```
Developer
  │  new YouTubeAI({ cookieHeader })
  ▼
┌──────────────────┐
│  YouTubeAI        │  holds the cookie header; lazily fetches + caches
│  (client)         │  USER_SESSION_ID via one plain page GET on first use
└────────┬──────────┘
         │  client.session(videoIdOrUrl)
         │    → resolveVideoId()
         ▼
┌──────────────────┐
│  ChatSession      │  per-video conversational state:
│                   │  sessionToken (self-chosen, stable for the session),
│                   │  lastClientMessageId (for chaining), lastChips
└────────┬──────────┘
         │  .summarize() / .ask(q) / .followUp(q)
         ▼
┌──────────────────┐
│  RequestBuilder   │  picks cold-start vs follow-up continuation shape
│                   │  based on session state; builds the continuation
│                   │  token (protobuf-ish encoder) + formData + the
│                   │  static minimal context.client template
└────────┬──────────┘
         │
         ▼
┌──────────────────┐
│  AuthSigner       │  SAPISIDHASH — recomputed fresh on every call from
│                   │  cookieHeader + cached USER_SESSION_ID + current ts
└────────┬──────────┘
         │
         ▼
┌──────────────────┐
│  HttpTransport    │  gzip the request body, attach headers, POST to
│                   │  /youtubei/v1/get_panel, gzip-decompress the response
└────────┬──────────┘
         │
         ▼
┌──────────────────┐
│  ResponseParser   │  extracts answer text + inline citations, chips,
│                   │  web-grounded RAG sources; classifies "soft
│                   │  failures" (generic error text, loggedOut:true)
│                   │  into typed errors instead of returning them as
│                   │  a successful-looking answer
└────────┬──────────┘
         │  updates session.lastClientMessageId / session.lastChips
         ▼
Developer gets a typed result: { text, citations, chips, sources }
```

## Error model

The server frequently returns HTTP 200 with a degraded/generic answer
instead of a real HTTP error — both for bad/expired auth and for a
logged-out cookie set. `ResponseParser` must actively classify these
rather than hand back a "successful" generic string:

- **`AuthenticationError`** — cookies rejected outright, structurally
  invalid, or missing entirely for a capability that needs one
  (`session()`/`resumeSession()` without a `cookieHeader`).
- **`SessionExpiredError`** — cookies parse fine but the account shows as
  logged out (`mainAppWebResponseContext.loggedOut: true`, `logged_in:
  "0"`). Session cookies are not a "set once, forever" credential (see
  Known limitations) — this is the error a consuming app should catch to
  prompt for a fresh cookie header, rather than treating it as a generic
  failure.
- **`InvalidVideoIdentifierError`** — `session()` couldn't parse the given
  string as a video ID or a recognized URL shape.
- **`AskAIUnavailableError`** — a genuine generic-answer response from the
  server unrelated to auth (e.g. Ask AI not enabled for that video) —
  distinguished from `SessionExpiredError` by checking `loggedOut` first.
- **`TranscriptUnavailableError`** — `getTranscript()` found no
  transcript panel, or no segments in it (e.g. captions disabled for that
  video).

## Roadmap — explicitly out of scope for v1

- **A companion login CLI, in the shape originally planned here (a real
  but automated browser window, developer logs in, we read the resulting
  cookies), is a dead end — tried and confirmed blocked.** Launching
  Chrome via Playwright and navigating to Google's sign-in page gets
  rejected outright ("This browser or app may not be secure") before any
  credentials are even entered — Google's login flow detects automation
  fingerprints (`navigator.webdriver` and similar, set by any
  CDP-based automation tool) and blocks sign-in at that layer. This is a
  deliberate anti-automation control, not a bug, and stripping/spoofing
  those fingerprints to get past it would be evading that control rather
  than working within it — not something to build.

  The one remaining legitimate shape for this feature is reading cookies
  directly out of the developer's existing, already-logged-in Chrome
  profile on disk (the `yt-dlp --cookies-from-browser` approach) — no
  automated interaction with Google's login page at all, since the
  cookies already exist from a normal manual session. On macOS this means
  decrypting Chrome's cookie database using a key read from the
  Keychain (`security find-generic-password -s "Chrome Safe Storage"`,
  which prompts the user for OS-level consent), then AES-decrypting the
  relevant rows — real engineering effort, and not verified against the
  current Chrome version's exact on-disk format. Deliberately not built
  for now; v1 stays with manual cookie-paste from DevTools, as documented
  in the README. Revisit this shape specifically if the login CLI is
  picked back up later — not the automated-browser-window approach.
- **A CLI** (`yt-ai summarize <url>`, `yt-ai ask <url> "question"`,
  `yt-ai history <url>`, `yt-ai transcript <url>`) — built, as a
  **separate `youtube-ai-sdk-cli`
  package** in [cli/](../cli/) rather than a `bin` entry on this one: the
  SDK stays at zero runtime dependencies for library consumers, and the
  CLI's own deps (currently just the SDK itself — argument parsing uses
  Node's built-in `node:util` `parseArgs`, no extra dependency needed)
  stay out of `node_modules` for everyone who only wants the library.
  Reads the cookie header from `YOUTUBE_COOKIE_HEADER`, same manual-paste
  story as the SDK — this doesn't solve the credential-input problem
  above, it still needs that. Conversations persist across separate CLI
  invocations by serializing session state to
  `~/.youtube-ai-sdk/sessions/<videoId>.json` and resuming from it,
  rather than anything server-side.
  **Not a real npm workspace** — `cli/package.json` depends on the SDK
  as a normal published version range (`"youtube-ai-sdk": "^1.0.0"`),
  resolved from the registry like any other consumer's install would be.
  A true npm workspace would need the SDK itself moved under a
  `packages/*` folder too (npm doesn't let the repo root be both the
  workspace root and a workspace member), which felt like more
  disruption than sharing a repo warranted — so the two packages are
  just independently versioned and published, and happen to live
  side by side in source control.

## Known limitations (carried over from the reverse-engineering notes)

- **Cookies go stale quickly — likely minutes, not hours.** Most likely
  because short-lived rotating tokens (`__Secure-1PSIDTS`/`3PSIDTS`) need
  a live browser's background refresh that a static cookie string can't
  provide. Narrowed during SDK smoke-testing to somewhere between ~12 and
  ~33 minutes — roughly the same ballpark as the `authorization` header's
  own ~17-minute window, not meaningfully longer. v1 has no
  token-refresh flow — a consuming app re-supplies the cookie header
  periodically, surfaced via `SessionExpiredError`.
- **Continuation fields 5/8** (used only in the cold-start shape) are
  populated with best-guess values (a timestamp-based nonce and a random
  token) that empirically work but aren't understood to be structurally
  checked vs. just accepted as present. Not a functional risk so far, just
  an open question about *why* they work.
- **Unauthenticated/logged-out behavior is untested for Ask AI** — out of
  scope there, since that capability's whole premise requires a real
  logged-in session. (`getTranscript()` is the exception — it's
  unauthenticated by design; see
  [reverse-engineering/transcript.md](reverse-engineering/transcript.md).)
- **`getTranscript()` always returns the video's default caption
  language** — no language/translation selection yet. See
  [reverse-engineering/open-questions.md](reverse-engineering/open-questions.md).

## Packaging

- **TypeScript** source (not JS + hand-authored `.d.ts`) — types fall out
  of the implementation.
- **tsup** for the build — ESM + CJS + `.d.ts` from one source tree.
- **vitest** for tests.
- Package layout:

```
youtube-ai-sdk/
├── src/
│   ├── index.ts              # public exports: YouTubeAI, error classes, types
│   ├── client.ts             # YouTubeAI — holds credentials, bootstraps USER_SESSION_ID
│   ├── session.ts            # ChatSession — per-video conversation state
│   ├── auth/
│   │   └── sapisidhash.ts    # signs a fresh authorization header per request
│   ├── protocol/
│   │   ├── videoId.ts        # resolveVideoId() — URL/bare-ID parsing
│   │   ├── continuation.ts   # protobuf-ish token encoder (minimal + cold-start shapes)
│   │   ├── requestBuilder.ts # body assembly + the static minimal context.client template
│   │   └── responseParser.ts # answer/citations/chips/sources + error classification
│   ├── transport/
│   │   └── http.ts           # gzip request, headers, POST, gzip-decompress response
│   └── errors.ts             # AuthenticationError, SessionExpiredError, etc.
├── test/
├── package.json              # "exports" map (ESM+CJS), "types", "files": ["dist", ...]
├── tsconfig.json
├── README.md
├── LICENSE
└── cli/                      # youtube-ai-sdk-cli — separate package, see above
    ├── src/
    │   ├── cli.ts             # command dispatch, arg parsing, error formatting
    │   └── sessionStore.ts    # persists serialize()d sessions to ~/.youtube-ai-sdk/
    ├── test/
    ├── package.json           # depends on the SDK via "^1.0.0" (see above)
    ├── README.md
    └── LICENSE
```
