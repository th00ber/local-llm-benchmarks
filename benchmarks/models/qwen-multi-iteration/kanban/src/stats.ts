// ============================================================
// Statistics for the bottom bar (pure, `now` injectable).
// ============================================================
import { isOverdue, todayISO } from './dates';
import type { BoardState } from './types';
import { isDoneColumn } from './state';

export interface Stats {
  /** Total number of cards across the whole board. */
  total: number;
  /** Cards whose due date is strictly before today. */
  overdue: number;
  /** Cards currently in the Done column. */
  done: number;
  /** Done / Total × 100, rounded (0 when there are no cards). */
  completionRate: number;
}

export function computeStats(state: BoardState, now: Date = new Date()): Stats {
  const allCards = state.columns.flatMap((c) => c.cards);
  const today = todayISO(now);

  const total = allCards.length;
  const overdue = allCards.filter((c) => isOverdue(c.dueDate, today)).length;
  const doneCol = state.columns.find(isDoneColumn);
  const done = doneCol ? doneCol.cards.length : 0;
  const completionRate = total === 0 ? 0 : Math.round((done / total) * 100);

  return { total, overdue, done, completionRate };
}
