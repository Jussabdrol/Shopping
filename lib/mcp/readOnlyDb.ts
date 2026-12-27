import { getPool } from "@/lib/db";

/** The only database capability the MCP tools get: running a query. */
export type Queryable = {
  query: (
    text: string,
    params?: unknown[]
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

export type RunReadOnly = <T>(fn: (db: Queryable) => Promise<T>) => Promise<T>;

export class DatabaseUnavailableError extends Error {
  constructor() {
    super("De database is niet geconfigureerd.");
  }
}

/**
 * Runs `fn` inside a READ ONLY transaction, so Postgres itself refuses
 * anything that is not a read. Deliberately bypasses `query()` from
 * lib/db.ts: that one applies db/schema.sql first, and the MCP endpoint
 * must never touch the schema.
 */
export const runReadOnly: RunReadOnly = async (fn) => {
  const pool = getPool();
  if (!pool) throw new DatabaseUnavailableError();
  const client = await pool.connect();
  try {
    await client.query("begin transaction read only");
    const result = await fn({
      query: (text, params) => client.query(text, params),
    });
    await client.query("commit");
    return result;
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};
