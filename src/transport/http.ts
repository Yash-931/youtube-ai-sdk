import { gzipSync } from "node:zlib";
import { HttpError, TimeoutError } from "../errors.js";

export const GET_PANEL_URL = "https://www.youtube.com/youtubei/v1/get_panel?prettyPrint=false";

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RETRIES = 2;
const BASE_RETRY_DELAY_MS = 500;

export interface RequestOptions {
  /** Per-request timeout in ms. */
  timeoutMs?: number;
  /** Retry attempts for transient (5xx/timeout/network) failures. */
  maxRetries?: number;
  /** Lets the caller cancel this request. */
  signal?: AbortSignal;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Runs one fetch under a timeout, layered on top of an optional
 * caller-supplied signal. A caller-triggered abort propagates as-is; a
 * timeout is reported as TimeoutError so retry logic can tell them apart. */
async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number, externalSignal?: AbortSignal): Promise<Response> {
  const timeoutController = new AbortController();
  const timer = setTimeout(() => timeoutController.abort(), timeoutMs);
  const onExternalAbort = () => timeoutController.abort(externalSignal?.reason);
  if (externalSignal?.aborted) {
    timeoutController.abort(externalSignal.reason);
  } else {
    externalSignal?.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    return await fetch(url, { ...init, signal: timeoutController.signal });
  } catch (error) {
    if (externalSignal?.aborted) throw error; // caller's own cancellation — propagate as-is
    if (timeoutController.signal.aborted) throw new TimeoutError(timeoutMs);
    throw error;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

function isRetryable(error: unknown, externalSignal: AbortSignal | undefined): boolean {
  if (externalSignal?.aborted) return false; // caller cancelled — never retry
  if (error instanceof HttpError) return error.status >= 500;
  if (error instanceof TimeoutError) return true;
  return error instanceof TypeError; // fetch's own network-failure type (DNS, connection reset, ...)
}

async function withRetries<T>(attempt: () => Promise<T>, maxRetries: number, externalSignal: AbortSignal | undefined): Promise<T> {
  for (let attemptIndex = 0; ; attemptIndex++) {
    try {
      return await attempt();
    } catch (error) {
      if (attemptIndex >= maxRetries || !isRetryable(error, externalSignal)) {
        throw error;
      }
      await sleep(BASE_RETRY_DELAY_MS * 2 ** attemptIndex + Math.random() * 100);
    }
  }
}

/** POSTs a gzip-compressed JSON body and returns the parsed JSON
 * response. Only the request body is gzipped manually — the response is
 * already decompressed by `fetch` itself (it decodes `Content-Encoding`
 * automatically), so gunzipping it again would throw. */
export async function postGzipJson(url: string, headers: Record<string, string>, body: unknown, options: RequestOptions = {}): Promise<unknown> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const payload = gzipSync(Buffer.from(JSON.stringify(body)));

  return withRetries(
    async () => {
      const response = await fetchWithTimeout(url, { method: "POST", headers, body: payload }, timeoutMs, options.signal);
      const text = await response.text();
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        throw new HttpError(response.status, `Non-JSON response body (HTTP ${response.status}).`, { cause: text });
      }

      if (response.status !== 200) {
        throw new HttpError(response.status, `Request failed with HTTP ${response.status}.`, { cause: json });
      }

      return json;
    },
    maxRetries,
    options.signal,
  );
}

/** A plain authenticated GET — used to derive USER_SESSION_ID from a
 * watch page's inline ytcfg data, with no SAPISIDHASH needed. */
export async function getText(url: string, headers: Record<string, string>, options: RequestOptions = {}): Promise<string> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;

  return withRetries(
    async () => {
      const response = await fetchWithTimeout(url, { method: "GET", headers }, timeoutMs, options.signal);
      if (response.status !== 200) {
        throw new HttpError(response.status, `Request failed with HTTP ${response.status}.`);
      }
      return response.text();
    },
    maxRetries,
    options.signal,
  );
}
