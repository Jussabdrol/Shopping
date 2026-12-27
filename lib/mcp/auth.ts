import { createHash, timingSafeEqual } from "node:crypto";

/** Shorter keys are treated as "not configured": the endpoint is public. */
export const MIN_API_KEY_LENGTH = 32;

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Checks the request against MCP_API_KEY. The key may arrive in either of
 * two headers:
 *   Authorization: Bearer <key>
 *   x-api-key: <key>
 *
 * Every candidate is hashed first so each comparison runs over two buffers
 * of equal length and takes the same time for any input. Both headers are
 * always compared. The key itself is never logged or returned.
 */
export function isAuthorized(
  authorization: string | null | undefined,
  apiKeyHeader: string | null | undefined,
  expected: string | undefined = process.env.MCP_API_KEY
): boolean {
  const key = (expected ?? "").trim();
  const match = /^Bearer[ ]+(.+)$/i.exec((authorization ?? "").trim());
  const bearer = match ? match[1].trim() : "";
  const apiKey = (apiKeyHeader ?? "").trim();

  const expectedDigest = digest(key);
  const bearerOk = timingSafeEqual(digest(bearer), expectedDigest) && bearer.length > 0;
  const apiKeyOk = timingSafeEqual(digest(apiKey), expectedDigest) && apiKey.length > 0;
  const configured = key.length >= MIN_API_KEY_LENGTH;
  return configured && (bearerOk || apiKeyOk);
}
