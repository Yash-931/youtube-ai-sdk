# Security Policy

## Supported versions

Pre-1.0 — only the latest version published on npm is supported. Fixes
land as a new patch/minor release, not backports.

| Version | Supported |
|---|---|
| latest `0.x` | ✅ |
| anything older | ❌ |

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting instead of opening a
public issue: go to this repository's **Security** tab → **Report a
vulnerability**. That opens a private advisory only you and the
maintainer can see until it's resolved.

Don't open a public issue or discussion for anything that could be
exploited before a fix ships.

## What counts as a security issue here

This package signs and sends requests using a real Google account's
session cookies (see [README.md](README.md) and
[docs/reverse-engineering/authentication.md](docs/reverse-engineering/authentication.md)).
Given that, in-scope reports include:

- Any way the SDK could leak, log, or expose a `cookieHeader`, a derived
  `authorization` header, or `USER_SESSION_ID` outside of the request
  it's meant for (e.g. in a thrown error, a debug log, anything written
  to disk).
- A vulnerability in a direct dependency that's reachable through this
  package's own code paths.
- Any other way using this package as documented could compromise the
  YouTube account whose cookies were supplied.

**Out of scope:** YouTube's own API behavior, rate-limiting, or account
actions on Google's side — this package has no control over those. Also
out of scope: the inherent risk of handing a cookie header to any
third-party code at all — see the Disclaimer in the README; that's a
property of how the SDK works, not a vulnerability to report per-case.

## Reporting a non-security bug

If YouTube changed something and a previously-working call now fails,
that's not a security issue — please use the
[issue template](.github/ISSUE_TEMPLATE/api-broken.yml) instead.
