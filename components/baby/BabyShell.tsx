"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addBabyCategoryAction,
  addBabyItemAction,
  deleteBabyCategoryAction,
  deleteBabyItemAction,
  loadBabyAction,
  renameBabyCategoryAction,
  reorderBabyCategoriesAction,
  reorderBabyItemsAction,
  toggleBabyItemAction,
  updateBabyItemAction,
} from "@/app/actions/baby";
import { daysUntil, relativeDay, shortDate, todayLocal } from "@/lib/baby/dates";
import {
  BABY_LIMITS,
  type BabyCategory,
  type BabyData,
  type BabyItem,
  type BabySettings,
} from "@/lib/baby/types";
import { BrandMark, Icon } from "../Icon";
import { InstallHelp } from "../InstallHelp";
import { ModuleNav } from "../ModuleNav";
import { CategorySheet, ItemSheet, type ItemPatch } from "./BabySheets";

const PREFS_KEY = "baby-prefs";
const ALL = "alles";

type Props = {
  initial: BabyData;
  /** Today's date as the server sees it; refreshed on the device after mount. */
  today: string;
};

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 3) | 8).toString(16);
  });
}

/** Open points first, then the checked ones; each in their own stored order. */
function sortItems(a: BabyItem, b: BabyItem): number {
  return (
    Number(a.done) - Number(b.done) ||
    a.position - b.position ||
    a.title.localeCompare(b.title, "nl")
  );
}

function burst(el: HTMLElement | null) {
  try {
    if (!el || typeof document.body.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const colors = ["#70657f", "#916a72", "#d9c3a3", "#b9aec6"];
    for (let i = 0; i < 12; i++) {
      const s = document.createElement("span");
      s.className = "baby-spark";
      s.style.left = `${x - 4}px`;
      s.style.top = `${y - 4}px`;
      s.style.background = colors[i % colors.length];
      if (i % 3 === 0) s.style.borderRadius = "50%";
      document.body.appendChild(s);
      const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.5;
      const dist = 30 + Math.random() * 30;
      const anim = s.animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          {
            transform: `translate(${(Math.cos(angle) * dist).toFixed(1)}px, ${(
              Math.sin(angle) * dist +
              12
            ).toFixed(1)}px) scale(.3) rotate(${180 + i * 40}deg)`,
            opacity: 0,
          },
        ],
        { duration: 600 + Math.random() * 200, easing: "cubic-bezier(.2,.7,.3,1)" }
      );
      anim.onfinish = () => s.remove();
      window.setTimeout(() => s.remove(), 1200);
    }
  } catch {
    /* decoration only */
  }
}

export function BabyShell({ initial, today: serverToday }: Props) {
  const [settings, setSettings] = useState<BabySettings>(initial.settings);
  const [categories, setCategories] = useState<BabyCategory[]>(initial.categories);
  const [items, setItems] = useState<BabyItem[]>(initial.items);
  const [today, setToday] = useState(serverToday);
  const [filter, setFilter] = useState<string>(ALL);
  const [showDone, setShowDone] = useState(true);
  const [editId, setEditId] = useState<string | null>(null);
  const [catsOpen, setCatsOpen] = useState(false);
  const [justDone, setJustDone] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const pending = useRef(0);
  const version = useRef(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const listRef = useRef<HTMLDivElement>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const apply = useCallback((data: BabyData) => {
    setSettings(data.settings);
    setCategories(data.categories);
    setItems(data.items);
  }, []);

  /** Pulls the list again, e.g. after the other phone changed it. */
  const reload = useCallback(
    async (force: boolean) => {
      const seen = version.current;
      const data = await loadBabyAction();
      // Never overwrite a change that was made while the request was underway.
      if (force || (seen === version.current && pending.current === 0)) apply(data);
    },
    [apply]
  );

  const run = useCallback(
    async (fn: () => Promise<unknown>, done?: string) => {
      version.current += 1;
      pending.current += 1;
      let failed = false;
      try {
        await fn();
        if (done) notify(done);
      } catch {
        failed = true;
      } finally {
        pending.current -= 1;
      }
      if (failed) {
        notify("Opslaan lukte niet. De lijst is opnieuw geladen.");
        try {
          await reload(true);
        } catch {
          notify("Geen verbinding. Probeer het zo nog eens.");
        }
      }
    },
    [notify, reload]
  );

  useEffect(() => {
    setToday(todayLocal());
    try {
      const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      if (prefs && prefs.showDone === false) setShowDone(false);
    } catch {
      /* no stored preference */
    }
    function onVisible() {
      if (document.visibilityState !== "visible") return;
      setToday(todayLocal());
      if (pending.current === 0) reload(false).catch(() => {});
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  useEffect(() => {
    if (!justDone) return;
    const t = window.setTimeout(() => setJustDone(null), 1600);
    return () => window.clearTimeout(t);
  }, [justDone]);

  const byCategory = useMemo(() => {
    const map = new Map<string, BabyItem[]>();
    categories.forEach((c) => map.set(c.id, []));
    items.forEach((i) => map.get(i.categoryId)?.push(i));
    map.forEach((list) => list.sort(sortItems));
    return map;
  }, [categories, items]);

  const total = items.length;
  const doneCount = items.filter((i) => i.done).length;
  const activeFilter =
    filter === ALL || categories.some((c) => c.id === filter) ? filter : ALL;
  const editItem = editId ? items.find((i) => i.id === editId) ?? null : null;

  function maxPosition(categoryId: string, list: BabyItem[] = items): number {
    return list.reduce(
      (m, i) => (i.categoryId === categoryId ? Math.max(m, i.position) : m),
      0
    );
  }

  /* Items */

  function toggleItem(id: string, el: HTMLElement | null) {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    const done = !item.done;
    if (done) {
      setJustDone(id);
      burst(el);
    }
    setItems((prev) =>
      prev.map((i) =>
        i.id === id ? { ...i, done, doneAt: done ? new Date().toISOString() : null } : i
      )
    );
    run(() => toggleBabyItemAction(id, done));
  }

  function addItem(categoryId: string, title: string) {
    const id = newId();
    setItems((prev) => [
      ...prev,
      {
        id,
        categoryId,
        title,
        note: "",
        due: null,
        position: maxPosition(categoryId, prev) + 1,
        done: false,
        doneAt: null,
      },
    ]);
    run(() => addBabyItemAction({ id, categoryId, title }));
  }

  function saveItem(id: string, patch: ItemPatch) {
    setItems((prev) =>
      prev.map((i) =>
        i.id === id
          ? {
              ...i,
              ...patch,
              position:
                patch.categoryId === i.categoryId
                  ? i.position
                  : maxPosition(patch.categoryId, prev) + 1,
            }
          : i
      )
    );
    setEditId(null);
    run(() => updateBabyItemAction(id, patch), "Opgeslagen");
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    setEditId(null);
    run(() => deleteBabyItemAction(id), "Verwijderd");
  }

  /** Moves a point one place among the points with the same checked state. */
  function moveItem(id: string, dir: -1 | 1) {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    const all = byCategory.get(item.categoryId) ?? [];
    const peers = all.filter((i) => i.done === item.done);
    const rest = all.filter((i) => i.done !== item.done);
    const from = peers.findIndex((i) => i.id === id);
    const to = from + dir;
    if (from < 0 || to < 0 || to >= peers.length) return;
    [peers[from], peers[to]] = [peers[to], peers[from]];
    const ids = (item.done ? [...rest, ...peers] : [...peers, ...rest]).map((i) => i.id);
    const position = new Map(ids.map((x, n) => [x, n + 1]));
    setItems((prev) =>
      prev.map((i) => (position.has(i.id) ? { ...i, position: position.get(i.id)! } : i))
    );
    run(() => reorderBabyItemsAction(item.categoryId, ids));
  }

  /* Categories */

  function addCategory(label: string): boolean {
    const clean = label.trim().slice(0, BABY_LIMITS.label);
    if (!clean) return false;
    if (categories.some((c) => c.label.toLowerCase() === clean.toLowerCase())) {
      notify("Die categorie bestaat al.");
      return false;
    }
    const id = newId();
    setCategories((prev) => [...prev, { id, label: clean }]);
    run(() => addBabyCategoryAction({ id, label: clean }), "Categorie toegevoegd");
    return true;
  }

  function renameCategory(id: string, label: string) {
    const clean = label.trim().slice(0, BABY_LIMITS.label);
    const current = categories.find((c) => c.id === id);
    if (!current || !clean || clean === current.label) return;
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, label: clean } : c)));
    run(() => renameBabyCategoryAction(id, clean));
  }

  function moveCategory(id: string, dir: -1 | 1) {
    const from = categories.findIndex((c) => c.id === id);
    const to = from + dir;
    if (from < 0 || to < 0 || to >= categories.length) return;
    const next = [...categories];
    [next[from], next[to]] = [next[to], next[from]];
    setCategories(next);
    run(() => reorderBabyCategoriesAction(next.map((c) => c.id)));
  }

  function deleteCategory(id: string, moveToId: string | null) {
    const moving = byCategory.get(id) ?? [];
    if (moving.length > 0 && !moveToId) return;
    if (moveToId) {
      const base = maxPosition(moveToId);
      const position = new Map(moving.map((i, n) => [i.id, base + n + 1]));
      setItems((prev) =>
        prev.map((i) =>
          position.has(i.id)
            ? { ...i, categoryId: moveToId, position: position.get(i.id)! }
            : i
        )
      );
    }
    setCategories((prev) => prev.filter((c) => c.id !== id));
    if (filter === id) setFilter(ALL);
    run(() => deleteBabyCategoryAction(id, moveToId), "Categorie verwijderd");
  }

  function chooseFilter(id: string) {
    setFilter(id);
    const top = listRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) window.scrollTo(0, top + window.scrollY - 70);
  }

  function toggleShowDone() {
    const next = !showDone;
    setShowDone(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ showDone: next }));
    } catch {
      /* preference is a convenience only */
    }
  }

  async function signOut() {
    await fetch("/auth/signout", { method: "POST" });
    window.location.href = "/login";
  }

  const openItems = items.filter((i) => !i.done);
  const soon = openItems
    .map((i) => ({ item: i, days: daysUntil(i.due, today) }))
    .filter((x): x is { item: BabyItem; days: number } => x.days !== null && x.days <= 30)
    .sort((a, b) => a.days - b.days)
    .slice(0, 3);

  const visibleCategories = categories.filter(
    (c) => activeFilter === ALL || c.id === activeFilter
  );

  let editPeers: BabyItem[] = [];
  if (editItem) {
    editPeers = (byCategory.get(editItem.categoryId) ?? []).filter(
      (i) => i.done === editItem.done
    );
  }
  const editIndex = editItem ? editPeers.findIndex((i) => i.id === editItem.id) : -1;

  return (
    <div className="app has-module-nav">
      <header className="app-header">
        <div className="brand-row">
          <BrandMark icon="stroller" />
          <div className="brand-copy">
            <p className="eyebrow">Baby</p>
            <h1>{settings.title || "Afstreeplijst"}</h1>
          </div>
          <button className="logout-link" onClick={signOut} type="button">
            Uitloggen
          </button>
        </div>
      </header>

      <Hero
        settings={settings}
        total={total}
        done={doneCount}
        today={today}
        soon={soon}
        onOpen={setEditId}
      />

      <div className="baby-bar">
        <div className="baby-chips" role="group" aria-label="Kies een categorie">
          <button
            type="button"
            className="baby-chip"
            aria-pressed={activeFilter === ALL}
            onClick={() => chooseFilter(ALL)}
          >
            Alles <em>{openItems.length}</em>
          </button>
          {categories.map((c) => {
            const list = byCategory.get(c.id) ?? [];
            const open = list.filter((i) => !i.done).length;
            return (
              <button
                key={c.id}
                type="button"
                className="baby-chip"
                aria-pressed={activeFilter === c.id}
                onClick={() => chooseFilter(c.id)}
              >
                {c.label} <em>{open || (list.length ? "✓" : "0")}</em>
              </button>
            );
          })}
        </div>
      </div>

      <div className="baby-tools">
        <button
          type="button"
          className="baby-tool"
          aria-pressed={showDone}
          onClick={toggleShowDone}
        >
          <span className="baby-switch" aria-hidden="true" />
          Afgevinkt tonen
        </button>
        <button type="button" className="baby-tool" onClick={() => setCatsOpen(true)}>
          <Icon name="sliders" width="17" height="17" />
          Categorieën
        </button>
      </div>

      <main className="tab-content" aria-label="Afstreeplijst">
        <div className="baby-list" ref={listRef}>
          {visibleCategories.length === 0 ? (
            <p className="baby-empty">
              Er zijn nog geen categorieën. Maak er een aan via Categorieën.
            </p>
          ) : (
            visibleCategories.map((c) => (
              <Group
                key={c.id}
                category={c}
                items={byCategory.get(c.id) ?? []}
                showDone={showDone}
                justDone={justDone}
                today={today}
                onToggle={toggleItem}
                onOpen={setEditId}
                onAdd={addItem}
              />
            ))
          )}
          <p className="baby-foot">
            Tik op een punt om het te wijzigen, te verplaatsen of te verwijderen.
          </p>
        </div>
      </main>

      <footer className="app-footer">
        <InstallHelp />
      </footer>

      {editItem && (
        <ItemSheet
          key={editItem.id}
          item={editItem}
          categories={categories}
          canUp={editIndex > 0}
          canDown={editIndex >= 0 && editIndex < editPeers.length - 1}
          onClose={() => setEditId(null)}
          onSave={(patch) => saveItem(editItem.id, patch)}
          onDelete={() => removeItem(editItem.id)}
          onMove={(dir) => moveItem(editItem.id, dir)}
        />
      )}

      {catsOpen && (
        <CategorySheet
          categories={categories}
          countFor={(id) => byCategory.get(id)?.length ?? 0}
          onClose={() => setCatsOpen(false)}
          onAdd={addCategory}
          onRename={renameCategory}
          onMove={moveCategory}
          onDelete={deleteCategory}
        />
      )}

      <div className={`baby-toast${toast ? " on" : ""}`} role="status" aria-live="polite">
        {toast}
      </div>

      <ModuleNav active="baby" />
    </div>
  );
}

function DueChip({ item, today }: { item: BabyItem; today: string }) {
  if (item.done) return null;
  const days = daysUntil(item.due, today);
  if (days === null) return null;
  const tone = days < 0 ? " late" : days <= 14 ? " near" : "";
  return (
    <span className={`baby-due${tone}`}>
      {shortDate(item.due)} · {relativeDay(days)}
    </span>
  );
}

function Hero({
  settings,
  total,
  done,
  today,
  soon,
  onOpen,
}: {
  settings: BabySettings;
  total: number;
  done: number;
  today: string;
  soon: { item: BabyItem; days: number }[];
  onOpen: (id: string) => void;
}) {
  const days = daysUntil(settings.dueDate, today);
  const pct = total ? Math.round((100 * done) / total) : 0;
  const open = total - done;
  const R = 36;
  const C = 2 * Math.PI * R;

  let eyebrow = "Te gaan";
  let big = String(open);
  let unit = open === 1 ? "punt" : "punten";
  if (days !== null && days > 0) {
    const weeks = Math.max(1, Math.round(days / 7));
    eyebrow = settings.dueApprox ? "Nog ongeveer" : "Nog";
    big = String(weeks);
    unit = `${weeks === 1 ? "week" : "weken"} tot ${
      settings.dueLabel || shortDate(settings.dueDate)
    }`;
  } else if (days !== null) {
    eyebrow = "Het is zover";
    big = "0";
    unit = "weken te gaan";
  }

  return (
    <section className="baby-hero" aria-live="polite">
      <div className="baby-hero-main">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <p className="baby-big">
            {big}
            <small>{unit}</small>
          </p>
        </div>
        <div className="baby-ring" role="img" aria-label={`${pct} procent gedaan`}>
          <svg viewBox="0 0 88 88" aria-hidden="true">
            <circle className="track" cx="44" cy="44" r={R} />
            <circle
              className="fill"
              cx="44"
              cy="44"
              r={R}
              strokeDasharray={C.toFixed(1)}
              strokeDashoffset={(C * (1 - pct / 100)).toFixed(1)}
            />
          </svg>
          <b>{pct}%</b>
        </div>
      </div>
      <p className="baby-count">
        {total ? (
          <>
            <strong>{done}</strong> van {total} gedaan · <strong>{open}</strong> te gaan
          </>
        ) : (
          "De lijst is nog leeg. Voeg hieronder je eerste punt toe."
        )}
      </p>
      {soon.length > 0 && (
        <ul className="baby-soon" aria-label="Eerstvolgende datums">
          {soon.map(({ item }) => (
            <li key={item.id}>
              <button type="button" onClick={() => onOpen(item.id)}>
                <span>{item.title}</span>
                <DueChip item={item} today={today} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Group({
  category,
  items,
  showDone,
  justDone,
  today,
  onToggle,
  onOpen,
  onAdd,
}: {
  category: BabyCategory;
  items: BabyItem[];
  showDone: boolean;
  justDone: string | null;
  today: string;
  onToggle: (id: string, el: HTMLElement | null) => void;
  onOpen: (id: string) => void;
  onAdd: (categoryId: string, title: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const done = items.filter((i) => i.done).length;
  const complete = items.length > 0 && done === items.length;
  const visible = items.filter((i) => showDone || !i.done || justDone === i.id);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    onAdd(category.id, title);
    setDraft("");
  }

  return (
    <section className="baby-group">
      <div className="baby-group-head">
        <h2>{category.label}</h2>
        <span className={`baby-group-meta${complete ? " complete" : ""}`}>
          {items.length > 0 && (
            <span className="baby-mini" aria-hidden="true">
              <i style={{ width: `${Math.round((100 * done) / items.length)}%` }} />
            </span>
          )}
          {complete ? "klaar" : `${done}/${items.length}`}
        </span>
      </div>
      <div className="baby-card">
        {visible.length > 0 ? (
          <ul className="baby-rows">
            {visible.map((item) => (
              <li
                key={item.id}
                className={`baby-row${item.done ? " done" : ""}${
                  justDone === item.id && item.done ? " just" : ""
                }`}
              >
                <button
                  type="button"
                  className="baby-check"
                  role="checkbox"
                  aria-checked={item.done}
                  aria-label={`${item.done ? "Terugzetten" : "Afvinken"}: ${item.title}`}
                  onClick={(e) => onToggle(item.id, e.currentTarget)}
                >
                  <span className="check-circle" aria-hidden="true">
                    <Icon name="check" className="check-tick" width="15" height="15" />
                  </span>
                </button>
                <button
                  type="button"
                  className="baby-row-text"
                  aria-label={`Wijzigen: ${item.title}`}
                  onClick={() => onOpen(item.id)}
                >
                  <span className="baby-title">
                    <span>{item.title}</span>
                  </span>
                  <Icon name="pencil" className="baby-pen" width="15" height="15" />
                  {!item.done && item.due && (
                    <span className="baby-sub">
                      <DueChip item={item} today={today} />
                    </span>
                  )}
                  {item.note.trim() && <span className="baby-note">{item.note.trim()}</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          items.length > 0 && <p className="baby-all-done">Alles afgevinkt.</p>
        )}
        <form className="baby-add" onSubmit={submit} autoComplete="off">
          <span className="baby-add-plus" aria-hidden="true">
            <Icon name="plus" width="18" height="18" />
          </span>
          <input
            type="text"
            maxLength={BABY_LIMITS.title}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={`Nieuw punt in ${category.label}`}
            placeholder="Punt toevoegen"
            enterKeyHint="done"
          />
          {draft.trim() && <button type="submit">Voeg toe</button>}
        </form>
      </div>
    </section>
  );
}
