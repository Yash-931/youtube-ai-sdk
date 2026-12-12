import type { LocaleOptions, SaveTranscriptOptions, TranscriptOptions, YouTubeAI } from "./client.js";
import { NoActiveTurnError } from "./errors.js";
import { randomToken } from "./protocol/continuation.js";
import { buildColdStartRequest, buildFollowUpRequest } from "./protocol/requestBuilder.js";
import { parseAskResponse, type AskResult, type Suggestion } from "./protocol/responseParser.js";
import type { TranscriptSegment } from "./protocol/transcriptParser.js";

const SUMMARIZE_PROMPT = "Summarise the video";

export interface AskOptions {
  /** Cancels this call in flight. */
  signal?: AbortSignal;
}

/** One question/answer exchange in a session's history. */
export interface Turn {
  question: string;
  answer: AskResult;
}

/** The plain, JSON-safe state of a session — see ChatSession.serialize()
 * and YouTubeAI.resumeSession(). */
export interface SerializedSession {
  videoId: string;
  sessionToken: string;
  lastClientMessageId?: string;
  lastSuggestions: Suggestion[];
  history: Turn[];
}

export interface ChatSessionInit {
  locale?: LocaleOptions;
  /** @internal */
  initialState?: SerializedSession;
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
  private readonly locale: LocaleOptions | undefined;
  private lastClientMessageId: string | undefined;
  private lastSuggestions: Suggestion[];
  private history: Turn[];

  /** @internal — construct via YouTubeAI.session()/resumeSession() instead. */
  constructor(client: YouTubeAI, videoId: string, init: ChatSessionInit = {}) {
    this.client = client;
    this.videoId = videoId;
    this.locale = init.locale;
    this.sessionToken = init.initialState?.sessionToken ?? randomToken();
    this.lastClientMessageId = init.initialState?.lastClientMessageId;
    this.lastSuggestions = init.initialState?.lastSuggestions ?? [];
    this.history = init.initialState?.history ?? [];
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

  /** The question/answer history for this session, in order asked. */
  getHistory(): readonly Turn[] {
    return this.history;
  }

  /** This video's transcript. A convenience for `client.getTranscript(videoId)` —
   * works even though every other method on this class needs cookies. */
  async getTranscript(options: TranscriptOptions = {}): Promise<TranscriptSegment[]> {
    return this.client.getTranscript(this.videoId, options);
  }

  /** Fetches this video's transcript and writes it to a file. A
   * convenience for `client.saveTranscript(videoId, filePath)`. */
  async saveTranscript(filePath: string, options: SaveTranscriptOptions = {}): Promise<TranscriptSegment[]> {
    return this.client.saveTranscript(this.videoId, filePath, options);
  }

  /** The session's plain, JSON-safe state — pass to
   * YouTubeAI.resumeSession() to continue this conversation later, e.g.
   * after restoring it from storage. */
  serialize(): SerializedSession {
    return {
      videoId: this.videoId,
      sessionToken: this.sessionToken,
      lastClientMessageId: this.lastClientMessageId,
      lastSuggestions: [...this.lastSuggestions],
      history: this.history.map((turn) => ({ ...turn })),
    };
  }

  private async sendColdStart(promptText: string, signal: AbortSignal | undefined): Promise<AskResult> {
    const { body, clientMessageId } = buildColdStartRequest({
      videoId: this.videoId,
      sessionToken: this.sessionToken,
      promptText,
      clientContext: this.locale,
    });
    return this.send(promptText, body, clientMessageId, signal);
  }

  private async sendFollowUp(questionText: string, signal: AbortSignal | undefined): Promise<AskResult> {
    const { body, clientMessageId } = buildFollowUpRequest({
      videoId: this.videoId,
      sessionToken: this.sessionToken,
      questionText,
      previousClientMessageId: this.lastClientMessageId,
      clientContext: this.locale,
    });
    return this.send(questionText, body, clientMessageId, signal);
  }

  private async send(
    questionText: string,
    body: Record<string, unknown>,
    clientMessageId: string,
    signal: AbortSignal | undefined,
  ): Promise<AskResult> {
    const responseJson = await this.client.callGetPanel(this.videoId, body, signal);
    const result = parseAskResponse(responseJson);
    this.lastClientMessageId = clientMessageId;
    this.lastSuggestions = result.suggestions;
    this.history.push({ question: questionText, answer: result });
    return result;
  }
}
