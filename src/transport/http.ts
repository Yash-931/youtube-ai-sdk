import { gzipSync } from "node:zlib";
import { HttpError } from "../errors.js";

export const GET_PANEL_URL = "https://www.youtube.com/youtubei/v1/get_panel?prettyPrint=false";

/** POSTs a gzip-compressed JSON body and returns the parsed JSON
 * response. Only the request body is gzipped manually — the response is
 * already decompressed by `fetch` itself (it decodes `Content-Encoding`
 * automatically), so gunzipping it again would throw. */
export async function postGzipJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<unknown> {
  const payload = gzipSync(Buffer.from(JSON.stringify(body)));

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: payload,
  });

  const text = await response.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new HttpError(response.status, `Non-JSON response body (HTTP ${response.status}).`);
  }

  if (response.status !== 200) {
    throw new HttpError(response.status, `Request failed with HTTP ${response.status}.`);
  }

  return json;
}

/** A plain authenticated GET — used to derive USER_SESSION_ID from a
 * watch page's inline ytcfg data, with no SAPISIDHASH needed. */
export async function getText(url: string, headers: Record<string, string>): Promise<string> {
  const response = await fetch(url, { method: "GET", headers });
  if (response.status !== 200) {
    throw new HttpError(response.status, `Request failed with HTTP ${response.status}.`);
  }
  return response.text();
}
