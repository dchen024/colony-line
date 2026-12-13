import { randomBytes } from "node:crypto";
import { getStore } from "@netlify/blobs";

/**
 * Photos people send (cats, colony spots) are kept in Netlify Blobs and only shown to
 * signed-in staff. Claude sees each photo once, when the message comes in.
 */

export type Photo = { key: string; mediaType: string; base64: string };

const store = () => getStore({ name: "photos", consistency: "strong" });

export const PHOTO_MAX_BYTES = 4_500_000; // under Claude's 5 MB image limit
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export function isAllowedImage(mediaType: string): boolean {
  return ALLOWED.has(mediaType);
}

/** Save image bytes; returns what the agent needs to see it plus the key to show it later. */
export async function savePhoto(bytes: ArrayBuffer, mediaType: string, meta: Record<string, string>): Promise<Photo> {
  if (!isAllowedImage(mediaType)) throw new Error(`Unsupported image type: ${mediaType}`);
  if (bytes.byteLength > PHOTO_MAX_BYTES) throw new Error("Photo is too large");
  const key = `${new Date().toISOString().slice(0, 10)}/${randomBytes(9).toString("base64url")}`;
  await store().set(key, bytes, { metadata: { mediaType, ...meta } });
  return { key, mediaType, base64: Buffer.from(bytes).toString("base64") };
}

export async function readPhoto(key: string): Promise<{ bytes: ArrayBuffer; mediaType: string } | null> {
  const res = await store().getWithMetadata(key, { type: "arrayBuffer" });
  if (!res) return null;
  return { bytes: res.data, mediaType: String(res.metadata?.mediaType ?? "image/jpeg") };
}

/** "data:image/jpeg;base64,...." → bytes + type (simulator uploads). */
export function parseDataUrl(dataUrl: string): { bytes: ArrayBuffer; mediaType: string } | null {
  const m = dataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) return null;
  const buf = Buffer.from(m[2], "base64");
  return { bytes: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, mediaType: m[1] };
}
