"use server";

import { getAuthMode, getSessionFromCookies } from "@/lib/auth";
import { isIsoDate } from "@/lib/baby/dates";
import {
  BABY_LIMITS,
  type BabyCategory,
  type BabyData,
  type BabyItem,
} from "@/lib/baby/types";
import * as api from "@/lib/data/babyApi";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function requireAuth() {
  // The baby module only exists with a database behind a login.
  if (getAuthMode() !== "remote") throw new Error("Unavailable");
  const ok = await getSessionFromCookies();
  if (!ok) throw new Error("Unauthorized");
}

function uuid(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error("Ongeldig id");
  return value;
}

function uuids(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 500) throw new Error("Ongeldige lijst");
  return value.map(uuid);
}

function required(value: unknown, max: number): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) throw new Error("Vul een tekst in");
  return text.slice(0, max);
}

export async function loadBabyAction(): Promise<BabyData> {
  await requireAuth();
  return api.loadBaby();
}

export async function addBabyItemAction(input: {
  id: string;
  categoryId: string;
  title: string;
}): Promise<BabyItem> {
  await requireAuth();
  return api.addItem({
    id: uuid(input.id),
    categoryId: uuid(input.categoryId),
    title: required(input.title, BABY_LIMITS.title),
  });
}

export async function toggleBabyItemAction(id: string, done: boolean): Promise<void> {
  await requireAuth();
  await api.setItemDone(uuid(id), done === true);
}

export async function updateBabyItemAction(
  id: string,
  patch: { title: string; categoryId: string; due: string | null; note: string }
): Promise<BabyItem | null> {
  await requireAuth();
  const note = typeof patch.note === "string" ? patch.note.trim() : "";
  return api.updateItem(uuid(id), {
    title: required(patch.title, BABY_LIMITS.title),
    categoryId: uuid(patch.categoryId),
    due: isIsoDate(patch.due) ? patch.due : null,
    note: note.slice(0, BABY_LIMITS.note),
  });
}

export async function deleteBabyItemAction(id: string): Promise<void> {
  await requireAuth();
  await api.deleteItem(uuid(id));
}

export async function reorderBabyItemsAction(
  categoryId: string,
  ids: string[]
): Promise<void> {
  await requireAuth();
  await api.reorderItems(uuid(categoryId), uuids(ids));
}

export async function addBabyCategoryAction(input: {
  id: string;
  label: string;
}): Promise<BabyCategory> {
  await requireAuth();
  return api.addCategory({
    id: uuid(input.id),
    label: required(input.label, BABY_LIMITS.label),
  });
}

export async function renameBabyCategoryAction(id: string, label: string): Promise<void> {
  await requireAuth();
  await api.renameCategory(uuid(id), required(label, BABY_LIMITS.label));
}

export async function reorderBabyCategoriesAction(ids: string[]): Promise<void> {
  await requireAuth();
  await api.reorderCategories(uuids(ids));
}

export async function deleteBabyCategoryAction(
  id: string,
  moveToId: string | null
): Promise<void> {
  await requireAuth();
  await api.deleteCategory(uuid(id), moveToId ? uuid(moveToId) : null);
}
