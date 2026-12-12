export {
  YouTubeAI,
  type LocaleOptions,
  type SaveTranscriptOptions,
  type SessionOptions,
  type TranscriptOptions,
  type YouTubeAIOptions,
} from "./client.js";
export { ChatSession, type AskOptions, type SerializedSession, type Turn } from "./session.js";

export {
  AskAIUnavailableError,
  AuthenticationError,
  HttpError,
  InvalidVideoIdentifierError,
  NoActiveTurnError,
  SessionExpiredError,
  TimeoutError,
  TranscriptUnavailableError,
  YouTubeAIError,
} from "./errors.js";

export type { AskResult, Citation, Source, Suggestion } from "./protocol/responseParser.js";
export type { TranscriptSegment } from "./protocol/transcriptParser.js";

export { resolveVideoId } from "./protocol/videoId.js";
export { formatTranscript, type TranscriptFormat } from "./util/transcript.js";
