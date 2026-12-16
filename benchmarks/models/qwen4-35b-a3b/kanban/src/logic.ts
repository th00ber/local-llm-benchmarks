// ============================================================
// Logic — pure functions: filtering, statistics, serialization,
// default state. Kept DOM-free so it can be unit-tested with vitest.
// ============================================================

import type { BoardState, Card, Column, Priority, StorageLike } from './types';

export const STORAGE_KEY = 'kanban-board-state';
export const THEME_KEY = 'kanban-theme';
export const PRIORITIES: readonly Priority[] = ['Low', 'Medium', 'High'];

// ------------------------------------------------------------
// Identifiers
// ------------------------------------------------------------
let uidCounter = 0;

/** Generates a reasonably unique id (crypto may be unavailable in tests). */
export function uid(prefix = 'id'): string {
  uidCounter += 1;
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${uidCounter}-${rand}`;
}

// ------------------------------------------------------------
// Dates
// ------------------------------------------------------------

/** Today's date as a local ISO string `YYYY-MM-DD`. */
export function todayISO(): string {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

/** ISO date string offset by `days` days from today. */
export function dateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

/** A due date is overdue when it is set and strictly before today. */
export function isOverdue(dueDate: string, today: string = todayISO()): boolean {
  return dueDate !== '' && dueDate < today;
}

// ------------------------------------------------------------
// Filtering
// ------------------------------------------------------------

/** True when the card matches the search query and priority filter. */
export function cardMatches(
  card: Card,
  query: string,
  priorityFilter: 'All' | Priority,
): boolean {
  const q = query.trim().toLowerCase();
  const matchesQuery = q === '' || card.title.toLowerCase().includes(q);
  const matchesPriority = priorityFilter === 'All' || card.priority === priorityFilter;
  return matchesQuery && matchesPriority;
}

// ------------------------------------------------------------
// Statistics
// ------------------------------------------------------------

export interface BoardStats {
  total: number;
  overdue: number;
  done: number;
  /** Done / Total * 100, 0 when the board is empty */
  completionRate: number;
}

/**
 * Computes live statistics for the board.
 * "Done" counts cards located in the column named `Done`.
 */
export function computeStats(
  columns: Column[],
  today: string = todayISO(),
  doneColumnName = 'Done',
): BoardStats {
  let total = 0;
  let overdue = 0;
  let done = 0;
  for (const column of columns) {
    for (const card of column.cards) {
      total += 1;
      if (isOverdue(card.dueDate, today)) overdue += 1;
    }
    if (column.name === doneColumnName) done += column.cards.length;
  }
  const completionRate = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, overdue, done, completionRate };
}

// ------------------------------------------------------------
// Serialization (persistence helpers)
// ------------------------------------------------------------

export function serialize(state: BoardState): string {
  return JSON.stringify(state);
}

/** Validates and parses persisted state. Returns null when invalid. */
export function deserialize(json: string | null): BoardState | null {
  if (!json) return null;
  try {
    const data = JSON.parse(json);
    if (!data || !Array.isArray(data.columns)) return null;
    for (const column of data.columns) {
      if (
        typeof column.id !== 'string' ||
        typeof column.name !== 'string' ||
        !Array.isArray(column.cards)
      ) {
        return null;
      }
      for (const card of column.cards) {
        if (typeof card.id !== 'string' || typeof card.title !== 'string') return null;
      }
    }
    return data as BoardState;
  } catch {
    return null;
  }
}

/** Loads the persisted state or falls back to the default example board. */
export function loadState(storage: StorageLike): BoardState {
  return deserialize(storage.getItem(STORAGE_KEY)) ?? createDefaultState();
}

/** Persists the whole board state; failures (quota, private mode) are ignored. */
export function saveState(storage: StorageLike, state: BoardState): void {
  try {
    storage.setItem(STORAGE_KEY, serialize(state));
  } catch {
    /* storage unavailable — ignore */
  }
}

// ------------------------------------------------------------
// Default example board
// ------------------------------------------------------------

export function createDefaultState(): BoardState {
  return {
    columns: [
      {
        id: uid('col'),
        name: 'Backlog',
        cards: [
          {
            id: uid('card'),
            title: 'Research static site generators',
            description: 'Compare Astro, Vite and plain HTML setups.',
            priority: 'Medium',
            dueDate: '',
          },
          {
            id: uid('card'),
            title: 'Collect customer feedback',
            description: '',
            priority: 'Low',
            dueDate: dateOffset(14),
          },
        ],
      },
      {
        id: uid('col'),
        name: 'To Do',
        cards: [
          {
            id: uid('card'),
            title: 'Write project README',
            description: 'Include setup and test instructions.',
            priority: 'Low',
            dueDate: dateOffset(5),
          },
          {
            id: uid('card'),
            title: 'Fix login bug',
            description: 'Users get stuck after password reset.',
            priority: 'High',
            dueDate: dateOffset(-2), // overdue example
          },
        ],
      },
      {
        id: uid('col'),
        name: 'In Progress',
        cards: [
          {
            id: uid('card'),
            title: 'Design kanban board UI',
            description: '',
            priority: 'High',
            dueDate: dateOffset(2),
          },
        ],
      },
      {
        id: uid('col'),
        name: 'Done',
        cards: [
          {
            id: uid('card'),
            title: 'Set up repository',
            description: '',
            priority: 'Medium',
            dueDate: '',
          },
        ],
      },
    ],
  };
}