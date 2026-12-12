#!/usr/bin/env node
import { parseArgs } from "node:util";
import {
  AskAIUnavailableError,
  AuthenticationError,
  HttpError,
  InvalidVideoIdentifierError,
  NoActiveTurnError,
  resolveVideoId,
  SessionExpiredError,
  TimeoutError,
  TranscriptUnavailableError,
  YouTubeAI,
  type AskResult,
  type TranscriptSegment,
} from "youtube-ai-sdk";
import { loadSession, saveSession } from "./sessionStore.js";

const USAGE = `yt-ai — ask YouTube's Ask AI from the terminal

Usage:
  yt-ai summarize <url>              Summarize a video
  yt-ai ask <url> "<question>"       Ask a question (continues the saved
                                      conversation for that video, if any)
  yt-ai history <url>                Show the saved conversation so far
  yt-ai transcript <url>             Print the video's transcript (no login needed)

Options:
  --new     ask: start a fresh conversation instead of continuing the saved one
  --json    print the full structured result instead of plain text
  --help    show this message

summarize/ask/history require YOUTUBE_COOKIE_HEADER to be set to your
YouTube session's Cookie header — see youtube-ai-sdk's README for how to
copy it. transcript needs no cookie at all.
`;

function getCookieHeader(): string {
  const cookieHeader = process.env.YOUTUBE_COOKIE_HEADER;
  if (!cookieHeader) {
    throw new Error(
      "Missing YOUTUBE_COOKIE_HEADER environment variable. " +
        "Set it to your YouTube session's Cookie header — see youtube-ai-sdk's README for how to copy it.",
    );
  }
  return cookieHeader;
}

function printResult(result: AskResult, json: boolean): void {
  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  console.log(result.plainText);
  if (result.suggestions.length > 0) {
    console.log("\nSuggested follow-ups:");
    for (const suggestion of result.suggestions) {
      console.log(`  - ${suggestion.text}`);
    }
  }
}

async function runSummarize(urlOrId: string, json: boolean): Promise<void> {
  const client = new YouTubeAI({ cookieHeader: getCookieHeader() });
  const videoId = resolveVideoId(urlOrId);
  const saved = loadSession(videoId);
  const session = saved ? client.resumeSession(saved) : client.session(videoId);
  const result = await session.summarize();
  saveSession(session.serialize());
  printResult(result, json);
}

async function runAsk(urlOrId: string, question: string, forceNew: boolean, json: boolean): Promise<void> {
  const client = new YouTubeAI({ cookieHeader: getCookieHeader() });
  const videoId = resolveVideoId(urlOrId);
  const saved = forceNew ? undefined : loadSession(videoId);
  const session = saved ? client.resumeSession(saved) : client.session(videoId);
  const result = await session.ask(question);
  saveSession(session.serialize());
  printResult(result, json);
}

function formatTimestamp(seconds: number): string {
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

function printTranscript(segments: TranscriptSegment[], json: boolean): void {
  if (json) {
    console.log(JSON.stringify(segments, null, 2));
    return;
  }
  for (const segment of segments) {
    console.log(`[${formatTimestamp(segment.startTimeSeconds)}] ${segment.text}`);
  }
}

async function runTranscript(urlOrId: string, json: boolean): Promise<void> {
  const client = new YouTubeAI(); // no cookieHeader needed
  const segments = await client.getTranscript(urlOrId);
  printTranscript(segments, json);
}

function runHistory(urlOrId: string, json: boolean): void {
  const videoId = resolveVideoId(urlOrId);
  const saved = loadSession(videoId);
  if (!saved || saved.history.length === 0) {
    console.log("No saved conversation for this video yet.");
    return;
  }
  if (json) {
    console.log(JSON.stringify(saved.history, null, 2));
    return;
  }
  for (const turn of saved.history) {
    console.log(`Q: ${turn.question}`);
    console.log(`A: ${turn.answer.plainText}\n`);
  }
}

function handleError(error: unknown): never {
  if (
    error instanceof SessionExpiredError ||
    error instanceof AuthenticationError
  ) {
    console.error(`${error.message}\nYour cookie header is missing or expired — grab a fresh one and update YOUTUBE_COOKIE_HEADER.`);
  } else if (
    error instanceof InvalidVideoIdentifierError ||
    error instanceof NoActiveTurnError ||
    error instanceof AskAIUnavailableError ||
    error instanceof TranscriptUnavailableError ||
    error instanceof TimeoutError ||
    error instanceof HttpError
  ) {
    console.error(error.message);
  } else if (error instanceof Error) {
    console.error(error.message);
  } else {
    console.error("Unexpected error:", error);
  }
  process.exit(1);
}

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);

  if (!command || command === "--help" || command === "-h") {
    console.log(USAGE);
    process.exit(command ? 0 : 1);
  }

  if (command === "summarize") {
    const { positionals, values } = parseArgs({
      args: rest,
      options: { json: { type: "boolean", default: false } },
      allowPositionals: true,
    });
    const [url] = positionals;
    if (!url) throw new Error("Usage: yt-ai summarize <url>");
    await runSummarize(url, values.json);
  } else if (command === "ask") {
    const { positionals, values } = parseArgs({
      args: rest,
      options: { json: { type: "boolean", default: false }, new: { type: "boolean", default: false } },
      allowPositionals: true,
    });
    const [url, question] = positionals;
    if (!url || !question) throw new Error('Usage: yt-ai ask <url> "<question>"');
    await runAsk(url, question, values.new, values.json);
  } else if (command === "history") {
    const { positionals, values } = parseArgs({
      args: rest,
      options: { json: { type: "boolean", default: false } },
      allowPositionals: true,
    });
    const [url] = positionals;
    if (!url) throw new Error("Usage: yt-ai history <url>");
    runHistory(url, values.json);
  } else if (command === "transcript") {
    const { positionals, values } = parseArgs({
      args: rest,
      options: { json: { type: "boolean", default: false } },
      allowPositionals: true,
    });
    const [url] = positionals;
    if (!url) throw new Error("Usage: yt-ai transcript <url>");
    await runTranscript(url, values.json);
  } else {
    console.error(`Unknown command: ${command}\n`);
    console.log(USAGE);
    process.exit(1);
  }
}

main().catch(handleError);
