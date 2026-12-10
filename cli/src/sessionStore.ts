import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { SerializedSession } from "youtube-ai-sdk";

const SESSIONS_DIR = join(homedir(), ".youtube-ai-sdk", "sessions");

function sessionPath(videoId: string): string {
  return join(SESSIONS_DIR, `${videoId}.json`);
}

/** Reads a video's saved conversation state, if any — each CLI
 * invocation is a fresh process, so this is what lets ask()/followUp()
 * continue a prior conversation instead of starting over every time. */
export function loadSession(videoId: string): SerializedSession | undefined {
  const path = sessionPath(videoId);
  if (!existsSync(path)) return undefined;
  return JSON.parse(readFileSync(path, "utf8")) as SerializedSession;
}

export function saveSession(session: SerializedSession): void {
  mkdirSync(SESSIONS_DIR, { recursive: true });
  writeFileSync(sessionPath(session.videoId), JSON.stringify(session, null, 2));
}
