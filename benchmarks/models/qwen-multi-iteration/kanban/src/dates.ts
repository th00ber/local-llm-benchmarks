// ============================================================
// Date helpers (pure, dependency-free).
// All dates are handled as local-time ISO strings "YYYY-MM-DD",
// which compare correctly with plain string comparison.
// ============================================================

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Format a Date as a local-time ISO date (YYYY-MM-DD). */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Today's date as YYYY-MM-DD. `now` is injectable for tests. */
export function todayISO(now: Date = new Date()): string {
  return toISODate(now);
}

/** Return the ISO date offset by `days` from `now` (may be negative). */
export function addDaysISO(days: number, now: Date = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/**
 * A card is overdue when it has a due date strictly before today.
 * An empty due date ('') is never overdue.
 */
export function isOverdue(dueDate: string, todayIso: string): boolean {
  return dueDate !== '' && dueDate < todayIso;
}
