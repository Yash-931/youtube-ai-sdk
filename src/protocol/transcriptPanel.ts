import { base64UrlPercentPad, concatBytes, fieldBytes, fieldVarint } from "./protobuf.js";

/** The engagement panel identifier YouTube uses for the modern
 * transcript view — passed alongside `params` as sibling top-level
 * fields on a get_panel request (not wrapped into a `continuation`,
 * unlike Ask AI's panel). */
export const TRANSCRIPT_PANEL_ID = "PAmodern_transcript_view";

/** Builds the `params` token for the transcript panel: `{1: videoId,
 * 3: 1}`, wrapped as field 149. Needs nothing session- or
 * account-specific — the same value for every caller, for a given
 * video id, which is why getTranscript() needs no cookies at all. */
export function buildTranscriptPanelParams(videoId: string): string {
  const inner = concatBytes(fieldBytes(1, new TextEncoder().encode(videoId)), fieldVarint(3, 1));
  return base64UrlPercentPad(fieldBytes(149, inner));
}
