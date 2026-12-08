import { AskAIUnavailableError, SessionExpiredError } from "../errors.js";
import { stripMarkdown } from "../util/plainText.js";

const GENERIC_ERROR_TEXT = "Something went wrong. Please try again.";

export interface Citation {
  startIndex: number;
  length: number;
  videoId: string;
  startTimeSeconds: number;
  /** Direct link into the cited video at the cited timestamp. */
  url: string;
}

export interface Suggestion {
  id: string;
  text: string;
  continuation: string;
}

export interface Source {
  title: string;
  domain: string;
  url: string;
}

export interface AskResult {
  text: string;
  /** `text` with its light markdown (bold/italic/code/links/headers/bullets) stripped. */
  plainText: string;
  clientMessageId: string;
  citations: Citation[];
  suggestions: Suggestion[];
  sources: Source[];
}

function findOperations(responseJson: unknown): unknown[] {
  const ops = (responseJson as any)?.onResponseReceivedCommand?.listMutationCommand?.operations?.operations;
  return Array.isArray(ops) ? ops : [];
}

function extractCitations(textNode: any): Citation[] {
  const runs = textNode?.commandRuns;
  if (!Array.isArray(runs)) return [];
  const citations: Citation[] = [];
  for (const run of runs) {
    const watch = run?.onTap?.innertubeCommand?.watchEndpoint;
    if (watch && typeof run.startIndex === "number" && typeof run.length === "number") {
      const startTimeSeconds = watch.startTimeSeconds ?? 0;
      citations.push({
        startIndex: run.startIndex,
        length: run.length,
        videoId: watch.videoId,
        startTimeSeconds,
        url: `https://www.youtube.com/watch?v=${watch.videoId}&t=${startTimeSeconds}s`,
      });
    }
  }
  return citations;
}

function extractSuggestions(contents: any[]): Suggestion[] {
  for (const item of contents) {
    const chips = item?.youChatItemViewModel?.chipsData?.chipData;
    if (Array.isArray(chips)) {
      return chips
        .filter((chip) => chip?.text?.content && chip?.continuation)
        .map((chip) => ({
          id: chip.id,
          text: chip.text.content,
          continuation: chip.continuation,
        }));
    }
  }
  return [];
}

function extractSources(contents: any[]): Source[] {
  for (const item of contents) {
    const shelfItems = item?.youChatItemViewModel?.webData?.sourcesShelf?.horizontalShelfViewModel?.items;
    if (Array.isArray(shelfItems)) {
      return shelfItems
        .map((shelfItem) => {
          const metadata = shelfItem?.lockupViewModel?.metadata?.lockupMetadataViewModel;
          const url = shelfItem?.lockupViewModel?.commandContext?.onTap?.innertubeCommand?.urlEndpoint?.url;
          const title = metadata?.title?.content;
          const domain = metadata?.attribution?.attributionViewModel?.text?.content;
          return title && url ? { title, domain: domain ?? "", url } : null;
        })
        .filter((source): source is Source => source !== null);
    }
  }
  return [];
}

/** Finds the first answer item and assembles a typed result, or throws
 * for a logged-out account or a generic degraded answer — both come
 * back as a normal HTTP 200 and would otherwise look successful. */
export function parseAskResponse(responseJson: unknown): AskResult {
  const loggedOut = (responseJson as any)?.responseContext?.mainAppWebResponseContext?.loggedOut;
  if (loggedOut === true) {
    throw new SessionExpiredError();
  }

  const operations = findOperations(responseJson);
  for (const op of operations) {
    const contents = (op as any)?.insertItemSectionContent?.contents;
    if (!Array.isArray(contents)) continue;

    for (const item of contents) {
      const viewModel = item?.youChatItemViewModel;
      const text = viewModel?.text?.content;
      if (typeof text !== "string") continue;

      if (text.trim() === GENERIC_ERROR_TEXT) {
        throw new AskAIUnavailableError();
      }

      return {
        text,
        plainText: stripMarkdown(text),
        clientMessageId: viewModel.id,
        citations: extractCitations(viewModel.text),
        suggestions: extractSuggestions(contents),
        sources: extractSources(contents),
      };
    }
  }

  throw new AskAIUnavailableError("No answer content found in the response — the response shape may have changed.", {
    cause: responseJson,
  });
}
