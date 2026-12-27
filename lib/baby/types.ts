export type BabyCategory = {
  id: string;
  label: string;
};

export type BabyItem = {
  id: string;
  categoryId: string;
  title: string;
  note: string;
  /** ISO date (yyyy-mm-dd) or null. */
  due: string | null;
  position: number;
  done: boolean;
  /** ISO timestamp or null. */
  doneAt: string | null;
};

export type BabySettings = {
  title: string | null;
  /** ISO date (yyyy-mm-dd) or null. */
  dueDate: string | null;
  dueApprox: boolean;
  dueLabel: string | null;
};

export type BabyData = {
  settings: BabySettings;
  categories: BabyCategory[];
  items: BabyItem[];
};

export const BABY_LIMITS = {
  title: 140,
  note: 600,
  label: 40,
} as const;
