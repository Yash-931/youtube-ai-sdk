import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpError, TimeoutError } from "../src/errors.js";
import { getText, postGzipJson } from "../src/transport/http.js";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

describe("postGzipJson", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("retries a transient 5xx and returns the eventual success", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(503, { error: "unavailable" }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await postGzipJson("https://example.com", {}, { q: 1 }, { maxRetries: 1 });
    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry a 4xx and attaches the raw body as the error's cause", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => jsonResponse(400, { error: "bad request" }));
    vi.stubGlobal("fetch", fetchMock);

    const failure = await postGzipJson("https://example.com", {}, {}, { maxRetries: 2 }).catch((e) => e);
    expect(failure).toBeInstanceOf(HttpError);
    expect((failure as HttpError).status).toBe(400);
    expect((failure as HttpError).cause).toEqual({ error: "bad request" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("gives up once retries are exhausted on a persistent 5xx", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => jsonResponse(500, {}));
    vi.stubGlobal("fetch", fetchMock);

    await expect(postGzipJson("https://example.com", {}, {}, { maxRetries: 1 })).rejects.toThrow(HttpError);
    expect(fetchMock).toHaveBeenCalledTimes(2); // initial attempt + 1 retry
  });

  it("never retries once the caller's own signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn().mockRejectedValue(new DOMException("aborted", "AbortError"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      postGzipJson("https://example.com", {}, {}, { maxRetries: 2, signal: controller.signal }),
    ).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("getText", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("throws TimeoutError once the request exceeds timeoutMs", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((_url: string, init: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        });
      }),
    );

    await expect(getText("https://example.com", {}, { timeoutMs: 10, maxRetries: 0 })).rejects.toThrow(TimeoutError);
  });
});
