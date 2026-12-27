const MONTHS = [
  "jan", "feb", "mrt", "apr", "mei", "jun",
  "jul", "aug", "sep", "okt", "nov", "dec",
];

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toUtcDay(value) !== null;
}

function toUtcDay(value: string | null | undefined): number | null {
  const m = ISO_DATE.exec(value ?? "");
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const t = Date.UTC(y, mo - 1, d);
  const check = new Date(t);
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return Math.round(t / 86_400_000);
}

/** Whole days from `today` to `date`; negative when the date has passed. */
export function daysUntil(date: string | null | undefined, today: string): number | null {
  const a = toUtcDay(date);
  const b = toUtcDay(today);
  if (a === null || b === null) return null;
  return a - b;
}

/** "27 nov" */
export function shortDate(value: string | null | undefined): string {
  const m = ISO_DATE.exec(value ?? "");
  if (!m) return "";
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ""}`.trim();
}

export function relativeDay(days: number): string {
  if (days < 0) return "verlopen";
  if (days === 0) return "vandaag";
  if (days === 1) return "morgen";
  return `over ${days} dagen`;
}

/** The calendar date in the Netherlands, used for the first server render. */
export function todayInAmsterdam(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** The calendar date on this device. */
export function todayLocal(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
