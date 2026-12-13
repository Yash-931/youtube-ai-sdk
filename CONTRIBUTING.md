# Contributing

Thanks for considering a contribution. This is a small, mostly
solo-maintained package, so keep PRs focused — small, reviewable changes
land faster than large ones.

By participating, you're expected to follow the
[Code of Conduct](CODE_OF_CONDUCT.md). Security issues go through
[SECURITY.md](SECURITY.md), not a public issue or PR.

## Before you start

This package talks to an undocumented internal YouTube API — read
[docs/reverse-engineering/](docs/reverse-engineering/index.md) and
[docs/architecture.md](docs/architecture.md) first, so you know what's
confirmed, what's a working assumption, and what's deliberately out of
scope. If something that used to work has stopped, it may well be
YouTube's side that changed — see the
[issue template](.github/ISSUE_TEMPLATE/api-broken.yml) for that case
before assuming it's a bug in this code.

## Setup

```sh
npm install
npm run typecheck
npm test
npm run build
```

All four should pass before you open a PR, and after any change you make.

## Code style

- TypeScript, strict mode. Types should fall out of the implementation,
  not be hand-maintained separately.
- Comments are short and define the code's general behavior — not a
  narration of how a value or format was discovered. ("Why" is fine when
  it's non-obvious and load-bearing, e.g. *why* a specific encoding is
  required; a change-log of the reverse-engineering process is not —
  that belongs in [docs/reverse-engineering/](docs/reverse-engineering/index.md),
  not inline in `src/`.)
- Don't add abstractions, config options, or error handling for cases
  that can't currently happen. Match the existing scope of each module
  rather than generalizing ahead of a real need.

## Tests

Unit tests (`test/`) mock `YouTubeAI.callGetPanel` / `fetch` rather than
hitting the real network — see any existing test file for the pattern.
Add or update tests for any behavior change; a PR that changes behavior
without a test change will likely get asked for one.

## Contributing reverse-engineering findings

If you're updating the protocol docs (e.g. YouTube changed something, or
you've confirmed something currently listed as an open question):

- **Never commit a real cookie value, a real `authorization` header
  value, or any other live session/credential data** — not in a doc, not
  in a script, not in a commit message. Treat anything you capture from
  your own browser the same way `.gitignore`'s `analysis/` entry already
  does locally: keep raw captures out of git entirely, and only commit
  the *generalized* finding (field meanings, formulas, structure) once
  you've confirmed it.
- Example video ids and the opaque per-conversation/per-turn tokens
  (continuation field 4/8) are fine to include — they're not account
  credentials, as already noted in
  [docs/reverse-engineering/index.md](docs/reverse-engineering/index.md).
- Keep the doc split by topic (`endpoint-and-request.md`,
  `continuation-token.md`, `authentication.md`, `response-shape.md`,
  `open-questions.md`) rather than piling everything into one file.

## Opening a PR

- Explain *why*, not just what — especially for anything touching the
  protocol layer (`src/protocol/`, `src/auth/`), since the "why" is
  often a specific YouTube behavior that isn't obvious from the diff
  alone.
- Link to a captured request/response if a protocol change is based on
  one — redacted of any credential, per above.

## CI

Every push to `main` and every PR runs two jobs — see
`.github/workflows/ci.yml`:

- **build**: `npm run typecheck` + `npm run build` on Node 18.17 (the
  floor in `engines`), 20.x, and 22.x — the full range the *published
  package* claims to support.
- **test**: `npm test` on Node 22.x and 24.x only. vitest 5.x (kept for a
  fixed critical RCE in an earlier major — see below) only runs on Node
  ^22.12/^24/>=26, which is narrower than what the package itself
  supports; that's a constraint of the test runner, not of the SDK code.

A PR that fails either job won't be merged.

**If you're bumping vitest:** check its `engines.node` field first. Every
vitest major old enough to run on Node 18/20 carries a critical
`tinypool` prototype-pollution RCE (fixed only in 5.x, which dropped
Node 18/20 support) — there's no version that satisfies both "runs on
our stated floor" and "isn't carrying that RCE." Don't downgrade vitest
to "fix" a Node-version mismatch without checking this first.

## Releasing (maintainer only)

The SDK and the CLI are independently versioned and released — bumping
one never implies bumping the other. Both share the same `NPM_TOKEN`
repository secret (an npm automation token with publish rights); either
publish workflow fails fast without it.

### The SDK (`youtube-ai-sdk`)

Tagged plain `vX.Y.Z`. Publishing is manual-trigger, not automatic on
every merge to `main`:

1. Bump the version in `package.json` (`npm version patch|minor|major`
   — don't hand-edit it, so the git tag stays in sync).
2. Push the commit and its tag.
3. Draft a [GitHub Release](https://github.com/Yash-931/youtube-ai-sdk/releases/new)
   for that tag, with notes from `CHANGELOG.md`'s `[Unreleased]` section
   moved under the new version heading.
4. Publishing the release triggers `.github/workflows/publish.yml`, which
   re-runs the full verification, checks the release tag matches
   `package.json`'s version, and runs `npm publish --provenance`.

### The CLI (`youtube-ai-sdk-cli`)

Same shape, but tagged `cli-vX.Y.Z` (the `cli-` prefix is what tells
`publish-cli.yml` apart from the SDK's own `publish.yml` — releasing one
never triggers the other):

1. Bump the version in `cli/package.json` (hand-edit is fine here, since
   `npm version` would tag `vX.Y.Z` without the `cli-` prefix) and, if
   the CLI now needs a newer SDK, its `"youtube-ai-sdk"` dependency range.
2. Commit, then tag and push as `cli-vX.Y.Z` (e.g. `git tag cli-v1.0.1`).
3. Draft a GitHub Release for that tag, with notes from
   `cli/CHANGELOG.md`'s `[Unreleased]` section moved under the new
   version heading.
4. Publishing the release triggers `.github/workflows/publish-cli.yml`,
   scoped to `cli/` — same verification-then-publish shape as the SDK's.
