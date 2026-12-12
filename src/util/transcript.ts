import type { TranscriptSegment } from "../protocol/transcriptParser.js";

export type TranscriptFormat = "text" | "json";

function formatTimestamp(seconds: number): string {
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Renders transcript segments as plain timestamped lines (`[m:ss] text`,
 * the default) or pretty-printed JSON. */
export function formatTranscript(segments: TranscriptSegment[], format: TranscriptFormat = "text"): string {
  if (format === "json") {
    return JSON.stringify(segments, null, 2);
  }
  return segments.map((segment) => `[${formatTimestamp(segment.startTimeSeconds)}] ${segment.text}`).join("\n");
}
