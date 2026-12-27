import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { BABY_LIMITS } from "@/lib/baby/types";
import { isIsoDate } from "@/lib/baby/dates";

/**
 * One-time import for the baby module.
 *
 * The list itself is personal, so it is not part of this repository. Put it
 * in the BABY_SEED_JSON environment variable instead; it is imported exactly
 * once, the first time the app starts with empty baby tables. After that the
 * variable is ignored and can be removed.
 *
 * {
 *   "title": "…", "dueDate": "yyyy-mm-dd", "dueApprox": true, "dueLabel": "…",
 *   "categories": [{ "id": "a", "label": "…" }],
 *   "items": [{ "category": "a", "title": "…", "position": 1, "done": false,
 *               "doneAt": null, "due": null, "note": "" }]
 * }
 */

type SeedCategory = { key: string; label: string };
type SeedItem = {
  category: string;
  title: string;
  note: string;
  due: string | null;
  position: number;
  done: boolean;
  doneAt: string | null;
};
type Seed = {
  title: string | null;
  dueDate: string | null;
  dueApprox: boolean;
  dueLabel: string | null;
  categories: SeedCategory[];
  items: SeedItem[];
};

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function timestamp(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

export function parseBabySeed(raw: string): Seed {
  const data = JSON.parse(raw) as Record<string, unknown>;
  if (!data || typeof data !== "object") throw new Error("seed is not an object");

  const categories: SeedCategory[] = [];
  const seen = new Set<string>();
  for (const c of Array.isArray(data.categories) ? data.categories : []) {
    const key = text((c as Record<string, unknown>)?.id, 80);
    const label = text((c as Record<string, unknown>)?.label, BABY_LIMITS.label);
    if (!key || !label || seen.has(key)) continue;
    seen.add(key);
    categories.push({ key, label });
  }

  const items: SeedItem[] = [];
  for (const entry of Array.isArray(data.items) ? data.items : []) {
    const i = (entry ?? {}) as Record<string, unknown>;
    const title = text(i.title, BABY_LIMITS.title);
    const category = text(i.category, 80);
    if (!title || !seen.has(category)) continue;
    const done = i.done === true;
    items.push({
      category,
      title,
      note: text(i.note, BABY_LIMITS.note),
      due: isIsoDate(i.due) ? i.due : null,
      position: Number.isFinite(Number(i.position)) ? Math.trunc(Number(i.position)) : 0,
      done,
      doneAt: done ? timestamp(i.doneAt) : null,
    });
  }

  return {
    title: text(data.title, 80) || null,
    dueDate: isIsoDate(data.dueDate) ? data.dueDate : null,
    dueApprox: data.dueApprox === true,
    dueLabel: text(data.dueLabel, 40) || null,
    categories,
    items,
  };
}

export async function seedBabyFromEnv(pool: Pool): Promise<void> {
  const raw = process.env.BABY_SEED_JSON;
  if (!raw || !raw.trim()) return;

  const seed = parseBabySeed(raw);
  const client = await pool.connect();
  try {
    await client.query("begin");
    // Serialise concurrent starts so the list can never be imported twice.
    await client.query("select pg_advisory_xact_lock(74206001)");

    const state = await client.query<{ seeded: boolean; cats: string; items: string }>(
      `select exists (select 1 from baby_settings where seeded_at is not null) as seeded,
              (select count(*) from baby_categories) as cats,
              (select count(*) from baby_items) as items`
    );
    const { seeded, cats, items } = state.rows[0];
    if (seeded || Number(cats) > 0 || Number(items) > 0) {
      await client.query("rollback");
      return;
    }

    await client.query(
      `insert into baby_settings (id, title, due_date, due_approx, due_label, seeded_at)
            values (true, $1, $2, $3, $4, now())
       on conflict (id) do update
              set title = excluded.title,
                  due_date = excluded.due_date,
                  due_approx = excluded.due_approx,
                  due_label = excluded.due_label,
                  seeded_at = now(),
                  updated_at = now()`,
      [seed.title, seed.dueDate, seed.dueApprox, seed.dueLabel]
    );

    const idByKey = new Map<string, string>();
    for (const [index, c] of seed.categories.entries()) {
      const id = randomUUID();
      idByKey.set(c.key, id);
      await client.query(
        `insert into baby_categories (id, label, position) values ($1, $2, $3)`,
        [id, c.label, index + 1]
      );
    }

    for (const i of seed.items) {
      await client.query(
        `insert into baby_items
                (category_id, title, note, due_date, position, done, done_at)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [idByKey.get(i.category), i.title, i.note, i.due, i.position, i.done, i.doneAt]
      );
    }

    await client.query("commit");
    console.log(
      `Baby module seeded: ${seed.categories.length} categories, ${seed.items.length} items.`
    );
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
