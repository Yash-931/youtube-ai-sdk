# Authentication — SAPISIDHASH

« [back to index](index.md)

YouTube's own web client signs logged-in requests with an `authorization`
header built from three segments:

```
Authorization: SAPISIDHASH {segment, cookie = SAPISID}
                SAPISID1PHASH {segment, cookie = __Secure-1PAPISID}
                SAPISID3PHASH {segment, cookie = __Secure-3PAPISID}
```

where each `segment` is:

```
preimage = f"{USER_SESSION_ID} {timestamp} {cookie_value} {origin}"
hash     = sha1(preimage).hexdigest()
segment  = f"{timestamp}_{hash}_u"
```

- `origin` is `"https://www.youtube.com"` (scheme://host, default port
  omitted).
- The commonly-published public formula for this scheme omits
  `USER_SESSION_ID` entirely — that version produces hashes that don't
  match real traffic at all. `USER_SESSION_ID` is the missing ingredient:
  a `ytcfg` config value (`ytcfg.get('USER_SESSION_ID')` on a live page),
  **not** present in any cookie or in the request/response bodies
  themselves. It's stable per-account, not per-request.
- The trailing `_u` marks that `USER_SESSION_ID` was available when the
  hash was built — effectively always true for a logged-in session.

Verified 15/15 against real captured values (all 3 header segments × 5
independent captures) — the computed hash matched the real captured hash
exactly every time.

## How it was actually found

Not by guessing. Hooking `crypto.subtle.digest` and the header-setting
methods (`Headers.prototype.set`, `XMLHttpRequest.prototype
.setRequestHeader`) via an injected console script showed the digest hook
never fired — meaning the client's SHA-1 is a pure-JS implementation, not
the browser's native Web Crypto API — and produced a stack trace pointing
straight at the real header-building call site in YouTube's minified
client bundle. Reading that call chain revealed the exact preimage
construction above, which was then verified against real captured header
values.

A static brute-force attempt (every plausible cookie × origin string ×
field order × hash function, against several real captures at once)
found no match before this — correctly so, since the real formula hashes
an input (`USER_SESSION_ID`) that simply isn't present anywhere in a
static capture to brute-force against.

## Getting `USER_SESSION_ID` without a browser

A plain, hash-free `GET https://www.youtube.com/watch?v=<id>` with just
the session cookies attached returns `USER_SESSION_ID` inline in the
page's `ytcfg` data. No SAPISIDHASH, no API call, and no browser needed —
one lightweight page load derives it. This is what makes the cookie
header the SDK's *only* required input — everything else the auth scheme
needs is derived automatically.

## Two cookie-capture pitfalls worth knowing

- **"Copy as cURL" on a cache-served request silently omits the `Cookie`
  header.** When DevTools serves a request from disk/memory cache, no
  real network request went out, so there's no real `Cookie` header to
  copy (`Authorization` still shows, since it was computed before the
  cache check). Fix: disable cache and hard-reload before capturing.
- **`document.cookie` is not a substitute for a missing `Cookie` header.**
  It only returns JS-readable cookies. The `SAPISID`-family cookies used
  in the hash are deliberately JS-readable — that's the point of the
  scheme — but the actual login-identity cookies (`SID`, `HSID`, `SSID`,
  `LOGIN_INFO`, `__Secure-1PSID`/`3PSID`, the `SIDCC` family) are
  `HttpOnly` and invisible to `document.cookie`. Sending only the
  APISID-family cookies produces a request the server *accepts* (200 OK,
  correctly-hashed `authorization`) but treats as **logged out** — which
  looks identical to a generic degraded-answer failure from the client's
  point of view, not an obvious auth error.

## How long credentials stay valid

- The `authorization` header's timestamp is plaintext inside it, so its
  age is directly measurable. Observed failing somewhere under ~17
  minutes old — exact threshold unconfirmed, but any multi-step test
  needs to fit comfortably inside that window.
- Session cookies themselves go stale independently of that, and sooner
  than first expected: a capture confirmed still working at ~12 minutes
  old had already gone stale by ~33 minutes old. So the real window is
  roughly **12–33 minutes**, not the "hours" a first look suggested —
  likely because short-lived rotating tokens (`__Secure-1PSIDTS`/
  `3PSIDTS`) need a live browser's background refresh that a static
  cookie string can't provide. The SDK has no token-refresh flow; a
  consuming app re-supplies the cookie header periodically, surfaced via
  `SessionExpiredError`.
