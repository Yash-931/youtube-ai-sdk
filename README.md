# youtube-ai-sdk

[![CI](https://github.com/Yash-931/youtube-ai-sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/Yash-931/youtube-ai-sdk/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/youtube-ai-sdk.svg)](https://www.npmjs.com/package/youtube-ai-sdk)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

An unofficial, reverse-engineered SDK for YouTube's "Ask AI" (YouChat)
video-interaction feature — summaries, Q&A, follow-up conversations,
suggested questions, and transcripts — driven directly against YouTube's
own internal API.

> **Unofficial.** This talks to an internal endpoint YouTube's website
> uses for itself, not a published/public API. It can change or break
> without notice. See [docs/architecture.md](docs/architecture.md) and
> [docs/reverse-engineering/](docs/reverse-engineering/index.md) for how
> it was reverse-engineered and what's known/unknown about it.

**Node.js only — not browser-safe.** Auth is built on a real YouTube
account's session cookies; shipping that into a browser bundle would
expose a user's live session to whatever page embeds it.

## Disclaimer

This project is **not affiliated with, endorsed by, or sponsored by
Google LLC or YouTube**. "YouTube" is a trademark of Google LLC; its use
here is purely descriptive, to identify the service this talks to.

This talks to a private, undocumented endpoint YouTube's own web client
uses internally — not a published or supported API — found and described
through the reverse-engineering process in
[docs/reverse-engineering/](docs/reverse-engineering/index.md). It can change,
rate-limit, or stop working at any time without notice, and no version of
this package is guaranteed to keep working against a future YouTube
change. It's provided for research and personal/educational use, as-is,
with no warranty — see [LICENSE](LICENSE).

Using it means authenticating as a real Google account via that account's
own session cookies, against an endpoint Google hasn't published for
third-party use. You're responsible for your own compliance with
[YouTube's Terms of Service](https://www.youtube.com/t/terms) and
Google's own terms before using this against your account.

## Install

```sh
npm install youtube-ai-sdk
```

## The one input it needs: your session cookies

`getTranscript()` is the exception — it works with no cookies at all, see
[below](#transcripts). Everything else (`session()`, `ask()`,
`summarize()`, `followUp()`) needs a real account: the account-identity
value the auth scheme needs, the per-conversation session id, and the
request's client-metadata boilerplate are all derived or generated
internally, but you still need the `Cookie` header from an authenticated
YouTube session:

1. Open [youtube.com](https://www.youtube.com) in a browser, logged in.
2. Open DevTools → **Network** tab → check **Disable cache** → hard
   reload the page (important: a cache-served request won't have a real
   `Cookie` header to copy).
3. Ask the video an AI question (or open any request to `youtube.com`).
4. Click the request → **Headers** tab → **Request Headers** → find
   `cookie:` → copy its full value (click "view source"/the raw toggle
   if it's shown as a parsed table).

That cookie string is equivalent to your account's login — treat it like
a password: don't commit it, don't log it, don't send it anywhere you
don't trust.

**Heads up:** these cookies go stale within hours, not indefinitely
(short-lived tokens that a live browser normally refreshes in the
background). Catch `SessionExpiredError` and prompt for a fresh cookie
header when it's thrown.

## Usage

```ts
import { YouTubeAI } from "youtube-ai-sdk";

const client = new YouTubeAI({ cookieHeader: process.env.YOUTUBE_COOKIE_HEADER! });

// Accepts a bare video id or a full URL.
const session = client.session("https://www.youtube.com/watch?v=VIDEO_ID");

const summary = await session.summarize();
console.log(summary.text);

const answer = await session.ask("What's the main argument here?");
console.log(answer.text);

const more = await session.followUp("Can you say more about that?");
console.log(more.text);

console.log(session.getSuggestions()); // no network call — reads the last response
```

### Timeouts, retries, and cancellation

```ts
const client = new YouTubeAI({
  cookieHeader: process.env.YOUTUBE_COOKIE_HEADER!,
  timeoutMs: 30_000, // per-request timeout (default 30s)
  maxRetries: 2,     // retries on transient 5xx/timeout/network failures (default 2)
});

const controller = new AbortController();
const promise = session.ask("question", { signal: controller.signal });
controller.abort(); // cancels the in-flight request
```

Retries never apply to `SessionExpiredError` or other non-transient failures — a retry can't fix an expired cookie or a disabled feature. An aborted call is never retried either.

### Conversation history

```ts
console.log(session.getHistory()); // [{ question, answer }, ...] in order asked
```

### Resuming a session

A session's state is plain, JSON-safe data — persist it (a database, a file, a queue message) and reconstruct the same conversation later, in a different process:

```ts
const saved = session.serialize();
// ... later, possibly in a different process ...
const resumed = client.resumeSession(saved);
await resumed.followUp("one more question"); // continues the original conversation
```

### Locale

```ts
const client = new YouTubeAI({
  cookieHeader: process.env.YOUTUBE_COOKIE_HEADER!,
  locale: { hl: "fr", gl: "FR" }, // default for every session this client opens
});

// Or override it for just one session:
const session = client.session(videoUrl, { locale: { hl: "es", gl: "ES" } });
```

### Transcripts

No cookies needed — `getTranscript()` works on a client constructed with
no `cookieHeader` at all:

```ts
import { YouTubeAI } from "youtube-ai-sdk";

const client = new YouTubeAI(); // no cookieHeader
const segments = await client.getTranscript("https://www.youtube.com/watch?v=VIDEO_ID");
console.log(segments); // [{ text: "...", startTimeSeconds: 12.4 }, ...]

// Or from an existing session:
console.log(await session.getTranscript());
```

Always returns the video's default caption track — no
language/translation selection yet. Throws `TranscriptUnavailableError`
if the video has no transcript.

To save it straight to a file instead, use `saveTranscript()` — it
fetches the transcript, writes it, and still returns the segments:

```ts
await client.saveTranscript("VIDEO_ID", "transcript.txt");             // plain timestamped lines
await client.saveTranscript("VIDEO_ID", "transcript.json", { format: "json" });

// Or from an existing session:
await session.saveTranscript("transcript.txt");
```

`formatTranscript(segments, format)` is also exported directly, if you
already have segments (e.g. from `getTranscript()`) and just want the
formatted string without writing a file yourself.

### Result shape

```ts
interface AskResult {
  text: string;             // the answer, light markdown
  plainText: string;        // text with markdown stripped
  clientMessageId: string;
  citations: Citation[];    // inline timestamp links into the video, each with a ready-to-use `url`
  suggestions: Suggestion[]; // follow-up questions the model suggests
  sources: Source[];        // web-grounded citations, when the answer isn't purely video-based
}
```

### Errors

| Error | Meaning |
|---|---|
| `InvalidVideoIdentifierError` | `session()` couldn't parse the given string as a video id or URL. |
| `AuthenticationError` | The cookie header is missing a required cookie, or was rejected outright. |
| `SessionExpiredError` | Cookies parse fine, but the account shows as logged out server-side — supply a fresh cookie header. |
| `AskAIUnavailableError` | A genuine generic/degraded response unrelated to auth (e.g. Ask AI isn't enabled for this video). |
| `NoActiveTurnError` | `followUp()` was called before any turn exists in the session. |
| `TranscriptUnavailableError` | `getTranscript()` found no transcript for the video. |
| `HttpError` | A non-200 response or unparseable response body. Carries the raw body as `.cause`. |
| `TimeoutError` | A request didn't complete within `timeoutMs`. |

## Command-line interface

A separate package, [`youtube-ai-sdk-cli`](cli/README.md), wraps this SDK
for terminal use (`yt-ai summarize <url>`, `yt-ai ask <url> "question"`,
`yt-ai transcript <url>`, with conversations persisted between runs, and
`--output <path>`/`-o` to save a transcript to a file). It lives in
[cli/](cli/) in this same repo. `transcript` needs no setup;
`summarize`/`ask`/`history` still need a cookie supplied manually via an
environment variable — see its README.

## What's not here yet

- An automated login flow — tried and found not to work: Google's sign-in
  blocks automated browsers outright, before credentials are even
  entered. See [docs/architecture.md](docs/architecture.md#roadmap--explicitly-out-of-scope-for-v1)
  for what was tried and the one legitimate alternative shape left.
  Cookies are supplied manually as shown above (or via the CLI's env var).

## Development

```sh
npm install
npm run typecheck
npm test
npm run build
```

## More

- [docs/reverse-engineering/](docs/reverse-engineering/index.md) — how this
  endpoint was found and how each piece of the protocol works.
- [docs/architecture.md](docs/architecture.md) — how the SDK itself is
  built on top of that.
- [CHANGELOG.md](CHANGELOG.md).
- [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [SECURITY.md](SECURITY.md).
