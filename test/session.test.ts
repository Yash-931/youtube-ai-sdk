import { describe, expect, it, vi } from "vitest";
import type { YouTubeAI } from "../src/client.js";
import { NoActiveTurnError } from "../src/errors.js";
import { ChatSession } from "../src/session.js";

const VIDEO_ID = "wTg5tqkScxU";

function fakeAnswerResponse(id: string, content: string, extraContents: unknown[] = []) {
  return {
    onResponseReceivedCommand: {
      listMutationCommand: {
        operations: {
          operations: [
            {
              insertItemSectionContent: {
                contents: [{ youChatItemViewModel: { id, text: { content } } }, ...extraContents],
              },
            },
          ],
        },
      },
    },
  };
}

function fakeClientWith(
  callGetPanel: ReturnType<typeof vi.fn>,
  getTranscript?: ReturnType<typeof vi.fn>,
  saveTranscript?: ReturnType<typeof vi.fn>,
): YouTubeAI {
  return { callGetPanel, getTranscript, saveTranscript } as unknown as YouTubeAI;
}

describe("ChatSession", () => {
  it("sends a cold-start request for the first turn, then a follow-up for the next", async () => {
    // A real server echoes back the client's own clientMessageId as the
    // answer's id — mirror that here rather than a hardcoded id, so the
    // test doesn't depend on predicting the Date.now()-based value.
    const callGetPanel = vi
      .fn()
      .mockImplementationOnce(async (_videoId: string, body: any) =>
        fakeAnswerResponse(body.formData.inputComposerFormData.clientMessageId, "first answer"),
      )
      .mockImplementationOnce(async (_videoId: string, body: any) =>
        fakeAnswerResponse(body.formData.inputComposerFormData.clientMessageId, "second answer"),
      );

    const session = new ChatSession(fakeClientWith(callGetPanel), VIDEO_ID);

    const first = await session.ask("question one");
    expect(first.text).toBe("first answer");

    const second = await session.ask("question two");
    expect(second.text).toBe("second answer");

    expect(callGetPanel).toHaveBeenCalledTimes(2);
    const firstBody = callGetPanel.mock.calls[0]![1] as any;
    const secondBody = callGetPanel.mock.calls[1]![1] as any;

    // first call: cold-start shape — question text embedded in the continuation, no userInputText
    expect(firstBody.formData.inputComposerFormData.userInputText).toBeUndefined();
    // second call: follow-up shape — plaintext question + chained previousClientMessageId
    expect(secondBody.formData.inputComposerFormData.userInputText).toBe("question two");
    expect(secondBody.formData.inputComposerFormData.previousClientMessageId).toBe(
      firstBody.formData.inputComposerFormData.clientMessageId,
    );
  });

  it("followUp() throws NoActiveTurnError before any turn exists", async () => {
    const session = new ChatSession(fakeClientWith(vi.fn()), VIDEO_ID);
    await expect(session.followUp("question")).rejects.toThrow(NoActiveTurnError);
  });

  it("ask()/followUp() reject an empty or whitespace-only question before any network call", async () => {
    const callGetPanel = vi.fn();
    const session = new ChatSession(fakeClientWith(callGetPanel), VIDEO_ID);

    await expect(session.ask("   ")).rejects.toThrow(TypeError);
    await expect(session.followUp("")).rejects.toThrow(TypeError);
    expect(callGetPanel).not.toHaveBeenCalled();
  });

  it("forwards a locale override into the request's client context", async () => {
    const callGetPanel = vi.fn().mockImplementationOnce(async (_videoId: string, body: any) =>
      fakeAnswerResponse(body.formData.inputComposerFormData.clientMessageId, "answer"),
    );
    const session = new ChatSession(fakeClientWith(callGetPanel), VIDEO_ID, { locale: { hl: "fr", gl: "FR" } });

    await session.ask("question");

    const body = callGetPanel.mock.calls[0]![1] as any;
    expect(body.context.client.hl).toBe("fr");
    expect(body.context.client.gl).toBe("FR");
  });

  it("passes an AbortSignal through to the underlying client call", async () => {
    const callGetPanel = vi.fn().mockImplementationOnce(async (_videoId: string, body: any) =>
      fakeAnswerResponse(body.formData.inputComposerFormData.clientMessageId, "answer"),
    );
    const session = new ChatSession(fakeClientWith(callGetPanel), VIDEO_ID);
    const controller = new AbortController();

    await session.ask("question", { signal: controller.signal });

    expect(callGetPanel.mock.calls[0]![2]).toBe(controller.signal);
  });

  it("getHistory() records each question/answer turn in order", async () => {
    const callGetPanel = vi
      .fn()
      .mockImplementationOnce(async (_videoId: string, body: any) =>
        fakeAnswerResponse(body.formData.inputComposerFormData.clientMessageId, "first answer"),
      )
      .mockImplementationOnce(async (_videoId: string, body: any) =>
        fakeAnswerResponse(body.formData.inputComposerFormData.clientMessageId, "second answer"),
      );
    const session = new ChatSession(fakeClientWith(callGetPanel), VIDEO_ID);

    await session.ask("question one");
    await session.ask("question two");

    const history = session.getHistory();
    expect(history).toHaveLength(2);
    expect(history[0]!.question).toBe("question one");
    expect(history[0]!.answer.text).toBe("first answer");
    expect(history[1]!.question).toBe("question two");
    expect(history[1]!.answer.text).toBe("second answer");
  });

  it("serialize() then resuming from it continues the same conversation", async () => {
    const callGetPanel = vi
      .fn()
      .mockImplementationOnce(async (_videoId: string, body: any) =>
        fakeAnswerResponse(body.formData.inputComposerFormData.clientMessageId, "first answer"),
      )
      .mockImplementationOnce(async (_videoId: string, body: any) =>
        fakeAnswerResponse(body.formData.inputComposerFormData.clientMessageId, "second answer"),
      );
    const client = fakeClientWith(callGetPanel);
    const session = new ChatSession(client, VIDEO_ID);
    await session.ask("question one");

    const serialized = session.serialize();
    const resumed = new ChatSession(client, serialized.videoId, { initialState: serialized });

    // A resumed session continues as a follow-up, chained to the original turn.
    await resumed.ask("question two");
    const secondBody = callGetPanel.mock.calls[1]![1] as any;
    expect(secondBody.formData.inputComposerFormData.previousClientMessageId).toBe(
      serialized.lastClientMessageId,
    );
    expect(resumed.getHistory()).toHaveLength(2);
    expect(resumed.getHistory()[0]!.question).toBe("question one");
  });

  it("getSuggestions() reads cached chips without an extra network call", async () => {
    const response = fakeAnswerResponse("youchat-1", "answer", [
      {
        youChatItemViewModel: {
          chipsData: { chipData: [{ id: "c1", text: { content: "Why?" }, continuation: "tok" }] },
        },
      },
    ]);
    const callGetPanel = vi.fn().mockResolvedValueOnce(response);
    const session = new ChatSession(fakeClientWith(callGetPanel), VIDEO_ID);

    await session.ask("question");

    expect(session.getSuggestions()).toEqual([{ id: "c1", text: "Why?", continuation: "tok" }]);
    expect(callGetPanel).toHaveBeenCalledTimes(1);
  });

  it("getTranscript() delegates to the client with this session's videoId", async () => {
    const getTranscript = vi.fn().mockResolvedValue([{ text: "Hi.", startTimeSeconds: 0 }]);
    const session = new ChatSession(fakeClientWith(vi.fn(), getTranscript), VIDEO_ID);

    const result = await session.getTranscript();

    expect(result).toEqual([{ text: "Hi.", startTimeSeconds: 0 }]);
    expect(getTranscript).toHaveBeenCalledWith(VIDEO_ID, {});
  });

  it("saveTranscript() delegates to the client with this session's videoId and filePath", async () => {
    const saveTranscript = vi.fn().mockResolvedValue([{ text: "Hi.", startTimeSeconds: 0 }]);
    const session = new ChatSession(fakeClientWith(vi.fn(), undefined, saveTranscript), VIDEO_ID);

    const result = await session.saveTranscript("/tmp/out.txt", { format: "json" });

    expect(result).toEqual([{ text: "Hi.", startTimeSeconds: 0 }]);
    expect(saveTranscript).toHaveBeenCalledWith(VIDEO_ID, "/tmp/out.txt", { format: "json" });
  });
});
