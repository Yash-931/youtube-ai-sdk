import type { YouTubeAI } from "./client.js";
import { NoActiveTurnError } from "./errors.js";
import { randomToken } from "./protocol/continuation.js";
import { buildColdStartRequest, buildFollowUpRequest } from "./protocol/requestBuilder.js";
import { parseAskResponse, type AskResult, type Suggestion } from "./protocol/responseParser.js";

const SUMMARIZE_PROMPT = "Summarise the video";

export interface AskOptions {
  /** Cancels this call in flight. */
  signal?: AbortSignal;
}

function assertNonEmptyQuestion(question: string): void {
  if (question.trim().length === 0) {
    throw new TypeError("question must be a non-empty string");
  }
}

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
  async summarize(options: AskOptions = {}): Promise<AskResult> {
    return this.sendColdStart(SUMMARIZE_PROMPT, options.signal);
  }

  /** Asks a question. Opens the conversation (cold-start) if this is the
   * session's first turn, or continues it (follow-up, chained via
   * previousClientMessageId) otherwise. */
  async ask(question: string, options: AskOptions = {}): Promise<AskResult> {
    assertNonEmptyQuestion(question);
    if (this.lastClientMessageId === undefined) {
      return this.sendColdStart(question, options.signal);
    }
    return this.sendFollowUp(question, options.signal);
  }

  /** Continues an existing conversation — the same mechanism as ask() on
   * a session that already has a turn. Throws NoActiveTurnError if
   * called before any turn exists. */
  async followUp(question: string, options: AskOptions = {}): Promise<AskResult> {
    assertNonEmptyQuestion(question);
    if (this.lastClientMessageId === undefined) {
      throw new NoActiveTurnError();
    }
    return this.sendFollowUp(question, options.signal);
  }

  /** Suggested follow-up questions from the most recent answer. Reads
   * cached state from the last response — makes no network call. */
  getSuggestions(): Suggestion[] {
    return this.lastSuggestions;
  }

  private async sendColdStart(promptText: string, signal: AbortSignal | undefined): Promise<AskResult> {
    const { body, clientMessageId } = buildColdStartRequest({
      videoId: this.videoId,
      sessionToken: this.sessionToken,
      promptText,
    });
    return this.send(body, clientMessageId, signal);
  }

  private async sendFollowUp(questionText: string, signal: AbortSignal | undefined): Promise<AskResult> {
    const { body, clientMessageId } = buildFollowUpRequest({
      videoId: this.videoId,
      sessionToken: this.sessionToken,
      questionText,
      previousClientMessageId: this.lastClientMessageId,
    });
    return this.send(body, clientMessageId, signal);
  }

  private async send(body: Record<string, unknown>, clientMessageId: string, signal: AbortSignal | undefined): Promise<AskResult> {
    const responseJson = await this.client.callGetPanel(this.videoId, body, signal);
    const result = parseAskResponse(responseJson);
    this.lastClientMessageId = clientMessageId;
    this.lastSuggestions = result.suggestions;
    return result;
  }
}
