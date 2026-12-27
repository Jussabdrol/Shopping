"use client";

import { useEffect, useRef, useState } from "react";
import { shortDate, todayLocal } from "@/lib/baby/dates";
import { BABY_LIMITS, type BabyCategory, type BabyItem } from "@/lib/baby/types";
import { Icon } from "../Icon";

export type ItemPatch = {
  title: string;
  categoryId: string;
  due: string | null;
  note: string;
};

/** A bottom sheet on a phone, a centred dialog on a wide screen. */
function Sheet({
  labelledBy,
  onClose,
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    try {
      dialog.showModal();
    } catch {
      dialog.setAttribute("open", "");
    }
  }, []);

  return (
    <dialog
      ref={ref}
      className="baby-sheet"
      aria-labelledby={labelledBy}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {children}
    </dialog>
  );
}

function SheetHead({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  return (
    <div className="baby-sheet-head">
      <h2 id={id}>{title}</h2>
      <button type="button" className="baby-x" onClick={onClose} aria-label="Sluiten">
        <Icon name="close" width="16" height="16" />
      </button>
    </div>
  );
}

export function ItemSheet({
  item,
  categories,
  canUp,
  canDown,
  onClose,
  onSave,
  onDelete,
  onMove,
}: {
  item: BabyItem;
  categories: BabyCategory[];
  canUp: boolean;
  canDown: boolean;
  onClose: () => void;
  onSave: (patch: ItemPatch) => void;
  onDelete: () => void;
  onMove: (dir: -1 | 1) => void;
}) {
  const [title, setTitle] = useState(item.title);
  const [categoryId, setCategoryId] = useState(item.categoryId);
  const [due, setDue] = useState(item.due ?? "");
  const [note, setNote] = useState(item.note);
  const [sure, setSure] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) {
      titleRef.current?.focus();
      return;
    }
    const patch: ItemPatch = {
      title: clean,
      categoryId,
      due: due || null,
      note: note.trim(),
    };
    const unchanged =
      patch.title === item.title &&
      patch.categoryId === item.categoryId &&
      patch.due === item.due &&
      patch.note === item.note.trim();
    if (unchanged) onClose();
    else onSave(patch);
  }

  return (
    <Sheet labelledBy="baby-edit-title" onClose={onClose}>
      <form className="baby-sheet-body" onSubmit={submit} autoComplete="off">
        <SheetHead id="baby-edit-title" title="Punt wijzigen" onClose={onClose} />

        <div className="baby-field">
          <label htmlFor="baby-e-title">Wat moet er gebeuren</label>
          <input
            id="baby-e-title"
            ref={titleRef}
            type="text"
            maxLength={BABY_LIMITS.title}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <div className="baby-field-pair">
          <div className="baby-field">
            <label htmlFor="baby-e-cat">Categorie</label>
            <select
              id="baby-e-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="baby-field">
            <label htmlFor="baby-e-due">Datum (optioneel)</label>
            <div className="baby-date-row">
              <input
                id="baby-e-due"
                type="date"
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
              <button type="button" className="baby-btn small" onClick={() => setDue("")}>
                Wis
              </button>
            </div>
          </div>
        </div>

        <div className="baby-field">
          <label htmlFor="baby-e-note">Notitie (optioneel)</label>
          <textarea
            id="baby-e-note"
            maxLength={BABY_LIMITS.note}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div className="baby-field">
          <span className="baby-field-label">Volgorde in de categorie</span>
          <div className="baby-btn-row">
            <button
              type="button"
              className="baby-btn small"
              disabled={!canUp}
              onClick={() => onMove(-1)}
            >
              <Icon name="arrowUp" width="15" height="15" />
              Omhoog
            </button>
            <button
              type="button"
              className="baby-btn small"
              disabled={!canDown}
              onClick={() => onMove(1)}
            >
              <Icon name="arrowDown" width="15" height="15" />
              Omlaag
            </button>
          </div>
        </div>

        {item.done && item.doneAt && (
          <p className="baby-sheet-meta">Afgevinkt op {shortDate(todayLocal(new Date(item.doneAt)))}.</p>
        )}

        <div className="baby-btn-row spread">
          <button
            type="button"
            className={`baby-btn danger${sure ? " sure" : ""}`}
            onClick={() => (sure ? onDelete() : setSure(true))}
          >
            {sure ? "Zeker weten? Verwijder definitief" : "Verwijderen"}
          </button>
          <button type="submit" className="baby-btn primary">
            Opslaan
          </button>
        </div>
      </form>
    </Sheet>
  );
}

function CategoryRow({
  category,
  count,
  index,
  last,
  others,
  confirming,
  onRename,
  onMove,
  onAskDelete,
  onCancelDelete,
  onDelete,
}: {
  category: BabyCategory;
  count: number;
  index: number;
  last: boolean;
  others: BabyCategory[];
  confirming: boolean;
  onRename: (label: string) => void;
  onMove: (dir: -1 | 1) => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: (moveToId: string | null) => void;
}) {
  const [label, setLabel] = useState(category.label);
  const [target, setTarget] = useState(others[0]?.id ?? "");
  const points = count === 1 ? "1 punt" : `${count} punten`;

  useEffect(() => setLabel(category.label), [category.label]);
  useEffect(() => {
    if (!others.some((o) => o.id === target)) setTarget(others[0]?.id ?? "");
  }, [others, target]);

  function commit() {
    const clean = label.trim();
    if (!clean) setLabel(category.label);
    else if (clean !== category.label) onRename(clean);
  }

  return (
    <li className="baby-cat">
      <span className="baby-cat-move">
        <button
          type="button"
          className="baby-icon-btn"
          disabled={index === 0}
          onClick={() => onMove(-1)}
          aria-label={`${category.label} omhoog`}
        >
          <Icon name="arrowUp" width="15" height="15" />
        </button>
        <button
          type="button"
          className="baby-icon-btn"
          disabled={last}
          onClick={() => onMove(1)}
          aria-label={`${category.label} omlaag`}
        >
          <Icon name="arrowDown" width="15" height="15" />
        </button>
      </span>
      <input
        type="text"
        maxLength={BABY_LIMITS.label}
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        aria-label={`Naam van categorie ${category.label}`}
      />
      <button
        type="button"
        className="baby-icon-btn danger"
        onClick={onAskDelete}
        aria-label={`${category.label} verwijderen`}
      >
        <Icon name="trash" width="16" height="16" />
      </button>
      <span className="baby-cat-count">{points}</span>

      {confirming && (
        <div className="baby-cat-confirm">
          {count > 0 && others.length === 0 ? (
            <>
              <span>
                Dit is de enige categorie en er staan nog {points} in. Maak eerst een
                andere categorie aan.
              </span>
              <div className="baby-btn-row">
                <button type="button" className="baby-btn small" onClick={onCancelDelete}>
                  Terug
                </button>
              </div>
            </>
          ) : count > 0 ? (
            <>
              <label htmlFor={`baby-target-${category.id}`}>
                Waar moeten de {points} uit {category.label} naartoe?
              </label>
              <select
                id={`baby-target-${category.id}`}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                {others.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
              <div className="baby-btn-row">
                <button
                  type="button"
                  className="baby-btn small danger sure"
                  onClick={() => target && onDelete(target)}
                >
                  Verplaats en verwijder categorie
                </button>
                <button type="button" className="baby-btn small" onClick={onCancelDelete}>
                  Annuleer
                </button>
              </div>
            </>
          ) : (
            <>
              <span>{category.label} is leeg. Categorie verwijderen?</span>
              <div className="baby-btn-row">
                <button
                  type="button"
                  className="baby-btn small danger sure"
                  onClick={() => onDelete(null)}
                >
                  Verwijder categorie
                </button>
                <button type="button" className="baby-btn small" onClick={onCancelDelete}>
                  Annuleer
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </li>
  );
}

export function CategorySheet({
  categories,
  countFor,
  onClose,
  onAdd,
  onRename,
  onMove,
  onDelete,
}: {
  categories: BabyCategory[];
  countFor: (id: string) => number;
  onClose: () => void;
  onAdd: (label: string) => boolean;
  onRename: (id: string, label: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onDelete: (id: string, moveToId: string | null) => void;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (onAdd(draft)) setDraft("");
  }

  return (
    <Sheet labelledBy="baby-cats-title" onClose={onClose}>
      <div className="baby-sheet-body">
        <SheetHead id="baby-cats-title" title="Categorieën" onClose={onClose} />
        <p className="baby-sheet-meta">
          Pas een naam aan door erin te typen. Met de pijlen bepaal je de volgorde.
        </p>
        <ul className="baby-cats">
          {categories.map((c, index) => (
            <CategoryRow
              key={c.id}
              category={c}
              count={countFor(c.id)}
              index={index}
              last={index === categories.length - 1}
              others={categories.filter((o) => o.id !== c.id)}
              confirming={confirmId === c.id}
              onRename={(label) => onRename(c.id, label)}
              onMove={(dir) => onMove(c.id, dir)}
              onAskDelete={() => setConfirmId(c.id)}
              onCancelDelete={() => setConfirmId(null)}
              onDelete={(moveToId) => {
                setConfirmId(null);
                onDelete(c.id, moveToId);
              }}
            />
          ))}
        </ul>
        <form className="baby-cat-new" onSubmit={submit} autoComplete="off">
          <label className="sr-only" htmlFor="baby-cat-new">
            Nieuwe categorie
          </label>
          <input
            id="baby-cat-new"
            type="text"
            maxLength={BABY_LIMITS.label}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Nieuwe categorie"
          />
          <button type="submit" className="baby-btn primary">
            Toevoegen
          </button>
        </form>
        <div className="baby-btn-row end">
          <button type="button" className="baby-btn" onClick={onClose}>
            Klaar
          </button>
        </div>
      </div>
    </Sheet>
  );
}
