import { TranscriptUnavailableError } from "../errors.js";

export interface TranscriptSegment {
  text: string;
  startTimeSeconds: number;
}

function extractSegment(entry: any): TranscriptSegment | null {
  const marker = entry?.macroMarkersPanelItemViewModel;
  const contentItems = marker?.item?.timelineItemViewModel?.contentItems;
  const startTimeSeconds = marker?.onTap?.innertubeCommand?.watchEndpoint?.startTimeSeconds;
  if (!Array.isArray(contentItems) || typeof startTimeSeconds !== "number") return null;

  const text = contentItems
    .map((item: any) => item?.transcriptSegmentViewModel?.simpleText)
    .filter((t: unknown): t is string => typeof t === "string")
    .join(" ");
  return text ? { text, startTimeSeconds } : null;
}

/** Walks the transcript engagement panel's renderer tree and flattens
 * it into ordered segments, or throws if the video has no transcript
 * (captions disabled, or the panel's shape has changed). */
export function parseTranscriptResponse(responseJson: unknown): TranscriptSegment[] {
  const sections = (responseJson as any)?.content?.engagementPanelSectionListRenderer?.content
    ?.sectionListRenderer?.contents;
  if (!Array.isArray(sections)) {
    throw new TranscriptUnavailableError("No transcript panel found — this video likely has no captions.", {
      cause: responseJson,
    });
  }

  const segments: TranscriptSegment[] = [];
  for (const section of sections) {
    const items = section?.itemSectionRenderer?.contents;
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const segment = extractSegment(item);
      if (segment) segments.push(segment);
    }
  }

  if (segments.length === 0) {
    throw new TranscriptUnavailableError("No transcript segments found — this video likely has no captions.", {
      cause: responseJson,
    });
  }
  return segments;
}
