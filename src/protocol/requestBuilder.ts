import { buildClientContext, type ClientContextOptions } from "./clientContext.js";
import { buildColdStartContinuation, buildMinimalContinuation } from "./continuation.js";
import { buildTranscriptPanelParams, TRANSCRIPT_PANEL_ID } from "./transcriptPanel.js";

function newClientMessageId(): string {
  return `youchat-${Date.now()}`;
}

function baseContext(videoId: string, clientContext?: ClientContextOptions) {
  return {
    client: buildClientContext(videoId, clientContext),
    user: { lockedSafetyMode: false },
    request: { useSsl: true, internalExperimentFlags: [], consistencyTokenJars: [] },
  };
}

export interface BuiltRequest {
  body: Record<string, unknown>;
  clientMessageId: string;
}

/** The opening turn of a conversation: the prompt text lives inside the
 * continuation token itself (field 3), not in formData. Used both for
 * summarize() (canned prompt) and for ask() when called as the first
 * turn of a fresh session. */
export function buildColdStartRequest(options: {
  videoId: string;
  sessionToken: string;
  promptText: string;
  playerOffsetMs?: string;
  clientContext?: ClientContextOptions;
}): BuiltRequest {
  const clientMessageId = newClientMessageId();
  const continuation = buildColdStartContinuation(options.videoId, options.sessionToken, options.promptText);
  return {
    clientMessageId,
    body: {
      context: baseContext(options.videoId, options.clientContext),
      continuation,
      formData: {
        inputComposerFormData: {
          clientMessageId,
          playerOffsetMs: options.playerOffsetMs ?? "0",
        },
      },
    },
  };
}

/** A follow-up turn: the continuation stays the minimal, session-constant
 * shape, and the question text + conversation chaining move into plain
 * `formData`. */
export function buildFollowUpRequest(options: {
  videoId: string;
  sessionToken: string;
  questionText: string;
  previousClientMessageId?: string;
  playerOffsetMs?: string;
  clientContext?: ClientContextOptions;
}): BuiltRequest {
  const clientMessageId = newClientMessageId();
  const continuation = buildMinimalContinuation(options.videoId, options.sessionToken);
  const composer: Record<string, string> = {
    clientMessageId,
    playerOffsetMs: options.playerOffsetMs ?? "0",
    userInputText: options.questionText,
  };
  if (options.previousClientMessageId) {
    composer.previousClientMessageId = options.previousClientMessageId;
  }
  return {
    clientMessageId,
    body: {
      context: baseContext(options.videoId, options.clientContext),
      continuation,
      formData: { inputComposerFormData: composer },
    },
  };
}

/** A transcript panel request: `{context, panelId, params}` — unlike
 * Ask AI, there's no continuation envelope and no session state. */
export function buildTranscriptRequest(options: {
  videoId: string;
  clientContext?: ClientContextOptions;
}): Record<string, unknown> {
  return {
    context: baseContext(options.videoId, options.clientContext),
    panelId: TRANSCRIPT_PANEL_ID,
    params: buildTranscriptPanelParams(options.videoId),
  };
}
