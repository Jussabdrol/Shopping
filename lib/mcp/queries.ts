import { CATEGORIES, DAYS, DAY_KEYS } from "@/lib/constants";
import { todayInAmsterdam } from "@/lib/baby/dates";
import type { Queryable } from "./readOnlyDb";

export const TIME_ZONE = "Europe/Amsterdam";

/* ------------------------------------------------------------------ */
/* open_gerechten                                                      */
/* ------------------------------------------------------------------ */

export type OpenGerechten = {
  /** Week number as shown in the app ("Week 3"), or null without weeks. */
  week: number | null;
  gepland: number;
  gedaan: number;
  open: number;
  open_gerechten: { dag: string; naam: string; aantal_ingredienten: number }[];
};

/**
 * How the app stores a week menu:
 *  - `weeks`        one row per week, numbered 1, 2, 3 … (not calendar weeks)
 *  - `ingredients`  what is planned, per week and per day (`day_key` is
 *                   "Maandag" … "Zondag", or "general" for household items)
 *  - `checked_days` a day whose dish has been ticked off (cooked/eaten)
 *  - `checked_items` groceries ticked off in the shopping list (see
 *                   open_boodschappen below)
 *
 * The app has no separate dish name: a dish is a weekday with ingredients,
 * shown in the app as those ingredients separated by commas.
 */
type Menu = {
  /** The week the tools report on, or undefined without any week. */
  current: { id: string; num: number } | undefined;
  /** Per weekday of the current week: the names planned for it. */
  perDay: Map<string, string[]>;
  /** The weekdays of the current week that have a dish not yet ticked off. */
  open: string[];
};

async function loadMenu(db: Queryable): Promise<Menu> {
  const [weeksResult, ingredientsResult, checkedDaysResult] = [
    await db.query(`select id, week_num from weeks order by week_num asc`),
    await db.query(
      `select week_id, day_key, name
         from ingredients
        where day_key <> 'general'
        order by created_at asc, id asc`
    ),
    await db.query(`select week_id, day_key from checked_days`),
  ];

  const weeks = weeksResult.rows.map((r) => ({
    id: String(r.id),
    num: Number(r.week_num),
  }));

  const planned = new Map<string, Map<string, string[]>>();
  for (const row of ingredientsResult.rows) {
    const weekId = String(row.week_id);
    const day = String(row.day_key);
    if (!(DAYS as readonly string[]).includes(day)) continue;
    const perDay = planned.get(weekId) ?? new Map<string, string[]>();
    planned.set(weekId, perDay);
    perDay.set(day, [...(perDay.get(day) ?? []), String(row.name)]);
  }

  const checked = new Set(
    checkedDaysResult.rows.map((r) => `${String(r.week_id)}|${String(r.day_key)}`)
  );
  const isChecked = (weekId: string, day: string) => checked.has(`${weekId}|${day}`);
  const openDays = (weekId: string) =>
    DAYS.filter((day) => planned.get(weekId)?.has(day) && !isChecked(weekId, day));

  // The current week is the first one in which not all seven days are ticked
  // off, the same week the app itself opens on. When every week is fully
  // ticked, it is the last week.
  const current =
    weeks.find((w) => DAYS.some((day) => !isChecked(w.id, day))) ??
    weeks[weeks.length - 1];

  return {
    current,
    perDay: (current && planned.get(current.id)) ?? new Map<string, string[]>(),
    open: current ? openDays(current.id) : [],
  };
}

export async function openGerechten(db: Queryable): Promise<OpenGerechten> {
  const { current, perDay, open } = await loadMenu(db);

  if (!current) {
    return { week: null, gepland: 0, gedaan: 0, open: 0, open_gerechten: [] };
  }

  const plannedDays = DAYS.filter((day) => perDay.has(day));

  return {
    week: current.num,
    gepland: plannedDays.length,
    gedaan: plannedDays.length - open.length,
    open: open.length,
    open_gerechten: open.map((day) => {
      const names = perDay.get(day) ?? [];
      return { dag: day, naam: names.join(", "), aantal_ingredienten: names.length };
    }),
  };
}

/* ------------------------------------------------------------------ */
/* open_boodschappen                                                   */
/* ------------------------------------------------------------------ */

export type OpenBoodschappen = {
  /** Same week as open_gerechten reports on, or null without weeks. */
  week: number | null;
  totaal: number;
  afgevinkt: number;
  open: number;
  open_boodschappen: { naam: string; afdeling: string; aantal: number }[];
};

/**
 * The shopping list as the app's Boodschappen tab shows it: every
 * ingredient of the week (the weekdays, then "general"), where the same
 * name in the same department is one line that counts how often it occurs.
 * A line is ticked off when its first ingredient is in `checked_items`.
 * Lines come back in the app's order: per department, then as added.
 */
export async function openBoodschappen(db: Queryable): Promise<OpenBoodschappen> {
  const { current } = await loadMenu(db);

  if (!current) {
    return { week: null, totaal: 0, afgevinkt: 0, open: 0, open_boodschappen: [] };
  }

  const result = await db.query(
    `select i.day_key,
            i.name,
            i.category,
            (c.ingredient_id is not null) as afgevinkt
       from ingredients i
       left join checked_items c on c.ingredient_id = i.id
      where i.week_id = $1
      order by i.created_at asc, i.id asc`,
    [current.id]
  );

  type Line = { naam: string; category: string; aantal: number; afgevinkt: boolean };
  const lines = new Map<string, Line>();
  for (const dayKey of DAY_KEYS) {
    for (const row of result.rows) {
      if (String(row.day_key) !== dayKey) continue;
      const category = String(row.category);
      const key = `${String(row.name).toLowerCase()}|${category}`;
      const line = lines.get(key);
      if (line) {
        line.aantal += 1;
      } else {
        lines.set(key, {
          naam: String(row.name),
          category,
          aantal: 1,
          afgevinkt: row.afgevinkt === true,
        });
      }
    }
  }

  const perAfdeling = CATEGORIES.flatMap((cat) =>
    [...lines.values()]
      .filter((line) => line.category === cat.id)
      .map((line) => ({ ...line, afdeling: cat.label }))
  );
  const open = perAfdeling.filter((line) => !line.afgevinkt);

  return {
    week: current.num,
    totaal: perAfdeling.length,
    afgevinkt: perAfdeling.length - open.length,
    open: open.length,
    open_boodschappen: open.map(({ naam, afdeling, aantal }) => ({ naam, afdeling, aantal })),
  };
}

/* ------------------------------------------------------------------ */
/* baby_voortgang                                                      */
/* ------------------------------------------------------------------ */

export type BabyVoortgang = {
  peildatum: string;
  tijdzone: typeof TIME_ZONE;
  afgevinkt: number;
  totaal: number;
  open: number;
  per_categorie: { categorie: string; afgevinkt: number; totaal: number }[];
  laatste_7_dagen: {
    sinds: string;
    aantal: number;
    items: { titel: string; categorie: string; afgevinkt_op: string }[];
  };
};

function daysBefore(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - days)).toISOString().slice(0, 10);
}

/**
 * How the app stores the baby list:
 *  - `baby_categories` the groups of the list, in display order
 *  - `baby_items`      the points; `done` is the tick, `done_at` the moment
 *                      it was ticked (cleared again when unticked)
 *  - `baby_settings`   title and due date of the list (not used here)
 */
export async function babyVoortgang(
  db: Queryable,
  now: Date = new Date()
): Promise<BabyVoortgang> {
  const today = todayInAmsterdam(now);
  const since = daysBefore(today, 7);

  const categoriesResult = await db.query(
    `select c.label,
            count(i.id)::int as totaal,
            (count(i.id) filter (where i.done))::int as afgevinkt
       from baby_categories c
       left join baby_items i on i.category_id = c.id
      group by c.id, c.label, c.position, c.created_at
      order by c.position asc, c.created_at asc`
  );
  const recentResult = await db.query(
    `select i.title,
            c.label as categorie,
            to_char(i.done_at at time zone '${TIME_ZONE}', 'YYYY-MM-DD') as afgevinkt_op
       from baby_items i
       join baby_categories c on c.id = i.category_id
      where i.done
        and i.done_at is not null
        and (i.done_at at time zone '${TIME_ZONE}')::date >= $1::date
      order by i.done_at desc, i.title asc`,
    [since]
  );

  const perCategorie = categoriesResult.rows.map((r) => ({
    categorie: String(r.label),
    afgevinkt: Number(r.afgevinkt),
    totaal: Number(r.totaal),
  }));
  const totaal = perCategorie.reduce((sum, c) => sum + c.totaal, 0);
  const afgevinkt = perCategorie.reduce((sum, c) => sum + c.afgevinkt, 0);
  const items = recentResult.rows.map((r) => ({
    titel: String(r.title),
    categorie: String(r.categorie),
    afgevinkt_op: String(r.afgevinkt_op),
  }));

  return {
    peildatum: today,
    tijdzone: TIME_ZONE,
    afgevinkt,
    totaal,
    open: totaal - afgevinkt,
    per_categorie: perCategorie,
    laatste_7_dagen: { sinds: since, aantal: items.length, items },
  };
}
