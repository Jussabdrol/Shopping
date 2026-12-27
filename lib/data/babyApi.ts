import { query, withTransaction } from "@/lib/db";
import type {
  BabyCategory,
  BabyData,
  BabyItem,
  BabySettings,
} from "@/lib/baby/types";

type SettingsRow = {
  title: string | null;
  due_date: string | null;
  due_approx: boolean;
  due_label: string | null;
};
type CategoryRow = { id: string; label: string };
type ItemRow = {
  id: string;
  category_id: string;
  title: string;
  note: string;
  due_date: string | null;
  position: number;
  done: boolean;
  done_at: Date | null;
};

const ITEM_COLUMNS = `id, category_id, title, note,
  to_char(due_date, 'YYYY-MM-DD') as due_date, position, done, done_at`;

function toItem(row: ItemRow): BabyItem {
  return {
    id: row.id,
    categoryId: row.category_id,
    title: row.title,
    note: row.note,
    due: row.due_date,
    position: row.position,
    done: row.done,
    doneAt: row.done_at ? new Date(row.done_at).toISOString() : null,
  };
}

export async function loadBaby(): Promise<BabyData> {
  const [settingsResult, categoriesResult, itemsResult] = await Promise.all([
    query<SettingsRow>(
      `select title, to_char(due_date, 'YYYY-MM-DD') as due_date, due_approx, due_label
         from baby_settings limit 1`
    ),
    query<CategoryRow>(
      `select id, label from baby_categories order by position asc, created_at asc`
    ),
    query<ItemRow>(
      `select ${ITEM_COLUMNS} from baby_items order by position asc, created_at asc`
    ),
  ]);

  const s = settingsResult.rows[0];
  const settings: BabySettings = {
    title: s?.title ?? null,
    dueDate: s?.due_date ?? null,
    dueApprox: s?.due_approx ?? false,
    dueLabel: s?.due_label ?? null,
  };
  const categories: BabyCategory[] = categoriesResult.rows.map((r) => ({
    id: r.id,
    label: r.label,
  }));
  return { settings, categories, items: itemsResult.rows.map(toItem) };
}

/* Items */

export async function addItem(input: {
  id: string;
  categoryId: string;
  title: string;
}): Promise<BabyItem> {
  const result = await query<ItemRow>(
    `insert into baby_items (id, category_id, title, position)
          values ($1, $2, $3,
                  (select coalesce(max(position), 0) + 1
                     from baby_items where category_id = $2))
       returning ${ITEM_COLUMNS}`,
    [input.id, input.categoryId, input.title]
  );
  return toItem(result.rows[0]);
}

export async function setItemDone(id: string, done: boolean): Promise<void> {
  await query(
    `update baby_items
        set done = $2,
            done_at = case when $2 then now() else null end,
            updated_at = now()
      where id = $1`,
    [id, done]
  );
}

export async function updateItem(
  id: string,
  patch: { title: string; categoryId: string; due: string | null; note: string }
): Promise<BabyItem | null> {
  const result = await query<ItemRow>(
    `update baby_items
        set title = $2,
            note = $3,
            due_date = $4,
            position = case
              when category_id = $5 then position
              else (select coalesce(max(position), 0) + 1
                      from baby_items where category_id = $5)
            end,
            category_id = $5,
            updated_at = now()
      where id = $1
  returning ${ITEM_COLUMNS}`,
    [id, patch.title, patch.note, patch.due, patch.categoryId]
  );
  return result.rows[0] ? toItem(result.rows[0]) : null;
}

export async function deleteItem(id: string): Promise<void> {
  await query(`delete from baby_items where id = $1`, [id]);
}

/** Stores the given order (first id gets position 1) within one category. */
export async function reorderItems(categoryId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await query(
    `update baby_items i
        set position = o.ord, updated_at = now()
       from unnest($2::uuid[]) with ordinality as o(id, ord)
      where i.id = o.id and i.category_id = $1`,
    [categoryId, ids]
  );
}

/* Categories */

export async function addCategory(input: {
  id: string;
  label: string;
}): Promise<BabyCategory> {
  const result = await query<CategoryRow>(
    `insert into baby_categories (id, label, position)
          values ($1, $2, (select coalesce(max(position), 0) + 1 from baby_categories))
       returning id, label`,
    [input.id, input.label]
  );
  return result.rows[0];
}

export async function renameCategory(id: string, label: string): Promise<void> {
  await query(`update baby_categories set label = $2 where id = $1`, [id, label]);
}

export async function reorderCategories(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await query(
    `update baby_categories c
        set position = o.ord
       from unnest($1::uuid[]) with ordinality as o(id, ord)
      where c.id = o.id`,
    [ids]
  );
}

/**
 * Removes a category. Items in it move to `moveToId` first; a category that
 * still holds items is never deleted without a destination.
 */
export async function deleteCategory(
  id: string,
  moveToId: string | null
): Promise<void> {
  await withTransaction(async (client) => {
    const count = await client.query<{ n: string }>(
      `select count(*) as n from baby_items where category_id = $1`,
      [id]
    );
    if (Number(count.rows[0].n) > 0) {
      if (!moveToId || moveToId === id) {
        throw new Error("Deze categorie bevat nog punten.");
      }
      await client.query(
        `update baby_items i
            set category_id = $2,
                position = base.max_pos + moved.ord,
                updated_at = now()
           from (select id,
                        row_number() over (order by done asc, position asc, created_at asc) as ord
                   from baby_items where category_id = $1) as moved,
                (select coalesce(max(position), 0) as max_pos
                   from baby_items where category_id = $2) as base
          where i.id = moved.id`,
        [id, moveToId]
      );
    }
    await client.query(`delete from baby_categories where id = $1`, [id]);
  });
}
