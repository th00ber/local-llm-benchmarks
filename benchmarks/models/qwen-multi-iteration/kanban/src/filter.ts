// ============================================================
// Filtering & search: pure predicates applied per column at
// render time (hidden cards simply aren't rendered, so they
// leave no placeholder gap).
// ============================================================
import type { Card, Priority } from './types';

/** 'all' or a concrete priority. */
export type PriorityFilter = Priority | 'all';

export interface FilterOptions {
  /** Case-insensitive substring matched against card titles. */
  search: string;
  /** Only keep cards with this priority (or all). */
  priority: PriorityFilter;
}

/** Return the cards of one column that pass the current filters. */
export function filterCards(cards: Card[], opts: FilterOptions): Card[] {
  const q = opts.search.trim().toLowerCase();
  return cards.filter((card) => {
    const matchesSearch = q === '' || card.title.toLowerCase().includes(q);
    const matchesPriority = opts.priority === 'all' || card.priority === opts.priority;
    return matchesSearch && matchesPriority;
  });
}
