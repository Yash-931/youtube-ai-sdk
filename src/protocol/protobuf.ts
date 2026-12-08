/** Minimal protobuf varint/field encoding for the `continuation` token. */

const WIRE_TYPE_VARINT = 0;
const WIRE_TYPE_LENGTH_DELIMITED = 2;

/** Encodes a non-negative integer as a protobuf varint. Uses division/
 * modulo instead of bitwise ops so values above 2^31 (e.g. ms
 * timestamps) still encode correctly. */
export function encodeVarint(value: number): Uint8Array {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`varint value must be a non-negative integer, got ${value}`);
  }
  const bytes: number[] = [];
  let n = value;
  while (n >= 0x80) {
    bytes.push((n % 0x80) + 0x80);
    n = Math.floor(n / 0x80);
  }
  bytes.push(n);
  return new Uint8Array(bytes);
}

export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** A length-delimited (wire type 2) field: tag + length + raw bytes. */
export function fieldBytes(fieldNumber: number, data: Uint8Array): Uint8Array {
  const tag = encodeVarint((fieldNumber << 3) | WIRE_TYPE_LENGTH_DELIMITED);
  const length = encodeVarint(data.length);
  return concatBytes(tag, length, data);
}

/** A varint (wire type 0) field: tag + value. */
export function fieldVarint(fieldNumber: number, value: number): Uint8Array {
  const tag = encodeVarint((fieldNumber << 3) | WIRE_TYPE_VARINT);
  return concatBytes(tag, encodeVarint(value));
}

/** base64url-encodes data, then percent-escapes the padding (`=` ->
 * `%3D`). Not the same as Node's native `base64url` encoding, which
 * omits padding instead of escaping it — since this gets applied twice
 * for nested tokens, that would change the structure, not just the
 * look. */
export function base64UrlPercentPad(data: Uint8Array): string {
  const standard = Buffer.from(data).toString("base64");
  const urlSafe = standard.replace(/\+/g, "-").replace(/\//g, "_");
  return urlSafe.replace(/=/g, "%3D");
}
