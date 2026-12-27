import { createHash, timingSafeEqual } from "node:crypto";

/** Shorter keys are treated as "not configured": the endpoint is public. */
export const MIN_API_KEY_LENGTH = 32;

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Checks "Authorization: Bearer <key>" against MCP_API_KEY.
 *
 * Both sides are hashed first so the comparison always runs over two
 * buffers of equal length and takes the same time for any input.
 * The key itself is never logged or returned.
 */
export function isAuthorized(
  authorization: string | null | undefined,
  expected: string | undefined = process.env.MCP_API_KEY
): boolean {
  const key = (expected ?? "").trim();
  const match = /^Bearer[ ]+(.+)$/i.exec((authorization ?? "").trim());
  const presented = match ? match[1].trim() : "";

  // Always compare, also when the request can never succeed.
  const equal = timingSafeEqual(digest(presented), digest(key));
  const configured = key.length >= MIN_API_KEY_LENGTH;
  return configured && presented.length > 0 && equal;
}
