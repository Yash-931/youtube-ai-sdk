export { YouTubeAI, type YouTubeAIOptions } from "./client.js";
export { ChatSession, type AskOptions } from "./session.js";

export {
  AskAIUnavailableError,
  AuthenticationError,
  HttpError,
  InvalidVideoIdentifierError,
  NoActiveTurnError,
  SessionExpiredError,
  TimeoutError,
  YouTubeAIError,
} from "./errors.js";

export type { AskResult, Citation, Source, Suggestion } from "./protocol/responseParser.js";

export { resolveVideoId } from "./protocol/videoId.js";
