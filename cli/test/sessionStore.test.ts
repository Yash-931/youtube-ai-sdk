import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SerializedSession } from "youtube-ai-sdk";

let fakeHome: string;

beforeEach(() => {
  fakeHome = mkdtempSync(join(tmpdir(), "yt-ai-cli-test-"));
  vi.stubEnv("HOME", fakeHome);
  vi.resetModules();
});

afterEach(() => {
  rmSync(fakeHome, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

const FAKE_SESSION: SerializedSession = {
  videoId: "abc12345678",
  sessionToken: "token123",
  lastClientMessageId: "youchat-1",
  lastSuggestions: [],
  history: [{ question: "q1", answer: { text: "a1", plainText: "a1", clientMessageId: "youchat-1", citations: [], suggestions: [], sources: [] } }],
};

describe("sessionStore", () => {
  it("returns undefined for a video with no saved session", async () => {
    const { loadSession } = await import("../src/sessionStore.js");
    expect(loadSession("no-such-video")).toBeUndefined();
  });

  it("round-trips a session through save then load", async () => {
    const { loadSession, saveSession } = await import("../src/sessionStore.js");
    saveSession(FAKE_SESSION);
    expect(loadSession(FAKE_SESSION.videoId)).toEqual(FAKE_SESSION);
  });

  it("keeps separate videos in separate files", async () => {
    const { loadSession, saveSession } = await import("../src/sessionStore.js");
    saveSession(FAKE_SESSION);
    expect(loadSession("some-other-video")).toBeUndefined();
    expect(loadSession(FAKE_SESSION.videoId)).toEqual(FAKE_SESSION);
  });
});
