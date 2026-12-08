export { YouTubeAI, type YouTubeAIOptions } from "./client.js";
export { ChatSession } from "./session.js";

export {
  AskAIUnavailableError,
  AuthenticationError,
  HttpError,
  InvalidVideoIdentifierError,
  NoActiveTurnError,
  SessionExpiredError,
  YouTubeAIError,
} from "./errors.js";

export type { AskResult, Citation, Source, Suggestion } from "./protocol/responseParser.js";

export { resolveVideoId } from "./protocol/videoId.js";
