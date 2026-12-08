import type { YouTubeAI } from "./client.js";
import { NoActiveTurnError } from "./errors.js";
import { randomToken } from "./protocol/continuation.js";
import { buildColdStartRequest, buildFollowUpRequest } from "./protocol/requestBuilder.js";
import { parseAskResponse, type AskResult, type Suggestion } from "./protocol/responseParser.js";

const SUMMARIZE_PROMPT = "Summarise the video";

/** A conversation about one video. Mints its own random session token —
 * no browser-issued value is needed. */
export class ChatSession {
  readonly videoId: string;
  private readonly client: YouTubeAI;
  private readonly sessionToken: string;
  private lastClientMessageId: string | undefined;
  private lastSuggestions: Suggestion[] = [];

  /** @internal — construct via YouTubeAI.session() instead. */
  constructor(client: YouTubeAI, videoId: string) {
    this.client = client;
    this.videoId = videoId;
    this.sessionToken = randomToken();
  }

  /** The AI-generated video summary — a cold-start with a canned prompt. */
  async summarize(): Promise<AskResult> {
    return this.sendColdStart(SUMMARIZE_PROMPT);
  }

  /** Asks a question. Opens the conversation (cold-start) if this is the
   * session's first turn, or continues it (follow-up, chained via
   * previousClientMessageId) otherwise. */
  async ask(question: string): Promise<AskResult> {
    if (this.lastClientMessageId === undefined) {
      return this.sendColdStart(question);
    }
    return this.sendFollowUp(question);
  }

  /** Continues an existing conversation — the same mechanism as ask() on
   * a session that already has a turn. Throws NoActiveTurnError if
   * called before any turn exists. */
  async followUp(question: string): Promise<AskResult> {
    if (this.lastClientMessageId === undefined) {
      throw new NoActiveTurnError();
    }
    return this.sendFollowUp(question);
  }

  /** Suggested follow-up questions from the most recent answer. Reads
   * cached state from the last response — makes no network call. */
  getSuggestions(): Suggestion[] {
    return this.lastSuggestions;
  }

  private async sendColdStart(promptText: string): Promise<AskResult> {
    const { body, clientMessageId } = buildColdStartRequest({
      videoId: this.videoId,
      sessionToken: this.sessionToken,
      promptText,
    });
    return this.send(body, clientMessageId);
  }

  private async sendFollowUp(questionText: string): Promise<AskResult> {
    const { body, clientMessageId } = buildFollowUpRequest({
      videoId: this.videoId,
      sessionToken: this.sessionToken,
      questionText,
      previousClientMessageId: this.lastClientMessageId,
    });
    return this.send(body, clientMessageId);
  }

  private async send(body: Record<string, unknown>, clientMessageId: string): Promise<AskResult> {
    const responseJson = await this.client.callGetPanel(this.videoId, body);
    const result = parseAskResponse(responseJson);
    this.lastClientMessageId = clientMessageId;
    this.lastSuggestions = result.suggestions;
    return result;
  }
}
