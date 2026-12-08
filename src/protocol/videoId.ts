import { InvalidVideoIdentifierError } from "../errors.js";

const BARE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const PATH_ID_RE = /^([A-Za-z0-9_-]{11})/;

function tryParseUrl(input: string): URL | null {
  try {
    return new URL(input);
  } catch {
    try {
      return new URL(`https://${input}`);
    } catch {
      return null;
    }
  }
}

/**
 * Accepts either a bare 11-character video id or a full YouTube URL
 * (watch/youtu.be/embed/shorts/live, with or without extra query params
 * like `&t=`/`&list=`), and returns the bare video id. Throws
 * InvalidVideoIdentifierError for anything else, rather than letting a
 * malformed request go out to the API.
 */
export function resolveVideoId(input: string): string {
  const trimmed = input.trim();
  if (BARE_ID_RE.test(trimmed)) {
    return trimmed;
  }

  const url = tryParseUrl(trimmed);
  if (url) {
    const host = url.hostname.replace(/^(www\.|m\.)/, "");
    const path = url.pathname;

    if (host === "youtube.com" && path === "/watch") {
      const v = url.searchParams.get("v");
      if (v && BARE_ID_RE.test(v)) return v;
    }

    if (host === "youtu.be") {
      const match = path.slice(1).match(PATH_ID_RE);
      if (match?.[1]) return match[1];
    }

    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      for (const prefix of ["/embed/", "/shorts/", "/live/"]) {
        if (path.startsWith(prefix)) {
          const match = path.slice(prefix.length).match(PATH_ID_RE);
          if (match?.[1]) return match[1];
        }
      }
    }
  }

  throw new InvalidVideoIdentifierError(trimmed);
}
