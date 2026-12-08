/** A minimal `context.client` payload. The server doesn't require the
 * full device/browser metadata blob a real client normally sends, so
 * this stays a static, hardcoded template rather than being fetched or
 * captured per session. */

export interface ClientContextOptions {
  /** UI/content language, e.g. "en-US". */
  hl?: string;
  /** Geolocation country code, e.g. "US". */
  gl?: string;
  userAgent?: string;
  /** Pinned WEB InnerTube client version string. */
  clientVersion?: string;
}

export const DEFAULT_CLIENT_VERSION = "2.20261206.00.00";
export const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function buildClientContext(videoId: string, options: ClientContextOptions = {}) {
  return {
    hl: options.hl ?? "en-US",
    gl: options.gl ?? "US",
    clientName: "WEB",
    clientVersion: options.clientVersion ?? DEFAULT_CLIENT_VERSION,
    platform: "DESKTOP",
    userAgent: options.userAgent ?? DEFAULT_USER_AGENT,
    originalUrl: `https://www.youtube.com/watch?v=${videoId}`,
  };
}
