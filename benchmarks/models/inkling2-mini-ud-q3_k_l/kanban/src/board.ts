/**
 * Pure board logic — no DOM, no localStorage.
 * Every mutating function takes the current state and returns a NEW state
 * so the UI layer can re-render from a single source of truth.
 */
import type { BoardState, BoardStats, Card, Column, Priority } from './types';

export const DEFAULT_COLUMN_TITLES = ['Backlog', 'To Do', 'In Progress', 'Done'] as const;

export const PRIORITIES: Priority[] = ['Low', 'Medium', 'High'];

/** Create a unique id (crypto.randomUUID when available). */
export function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Today's date as YYYY-MM-DD (local time). */
export function todayISO(now: Date = new Date()): string {
  const d = now;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** A card is overdue when its due date is strictly before today. */
export function isOverdue(card: Card, today: string = todayISO()): boolean {
  return card.dueDate !== null && card.dueDate < today;
}

/** Type guard for the priority union. */
export function isValidPriority(value: unknown): value is Priority {
  return value === 'Low' || value === 'Medium' || value === 'High';
}

// ---------------------------------------------------------------------------
// Construction
// ---------------------------------------------------------------------------

/** An empty board with the four default columns. */
export function createDefaultBoard(): BoardState {
  return {
    columns: DEFAULT_COLUMN_TITLES.map((title) => ({
      id: uid(),
      title,
      cards: [],
    })),
  };
}

/** A small set of example cards spread across the four default columns. */
export function createExampleBoard(now: Date = new Date()): BoardState {
  const state = createDefaultBoard();
  const shift = (days: number): string => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    return todayISO(d);
  };

  const examples: Array<{ col: number; title: string; description: string; priority: Priority; dueDate: string | null }> = [
    { col: 0, title: 'Brainstorm product roadmap', description: 'Gather ideas and sort them by priority.', priority: 'Low', dueDate: null },
    { col: 0, title: 'Research UX patterns', description: '', priority: 'Low', dueDate: shift(10) },
    { col: 1, title: 'Design new onboarding flow', description: 'Sketch the first-run screens.', priority: 'High', dueDate: shift(3) },
    { col: 1, title: 'Write API documentation', description: '', priority: 'Medium', dueDate: shift(-2) },
    { col: 2, title: 'Implement drag & drop', description: 'Native HTML5 DnD, no libraries.', priority: 'High', dueDate: shift(1) },
    { col: 3, title: 'Set up repository', description: 'Git repo + CI skeleton.', priority: 'Medium', dueDate: shift(-1) },
    { col: 3, title: 'Choose fonts & colors', description: '', priority: 'Low', dueDate: shift(-3) },
  ];

  for (const ex of examples) {
    state.columns[ex.col].cards.push({
      id: uid(),
      title: ex.title,
      description: ex.description,
      priority: ex.priority,
      dueDate: ex.dueDate,
    });
  }
  return state;
}

/** Validate and normalise an unknown value into a BoardState. */
export function validateState(value: unknown): BoardState | null {
  if (typeof value !== 'object' || value === null) return null;
  const cols = (value as { columns?: unknown }).columns;
  if (!Array.isArray(cols)) return null;

  const columns: Column[] = [];
  for (const rawCol of cols) {
    if (typeof rawCol !== 'object' || rawCol === null) return null;
    const col = rawCol as { id?: unknown; title?: unknown; cards?: unknown };
    if (typeof col.id !== 'string' || typeof col.title !== 'string') return null;
    if (!Array.isArray(col.cards)) return null;

    const cards: Card[] = [];
    for (const rawCard of col.cards) {
      if (typeof rawCard !== 'object' || rawCard === null) return null;
      const c = rawCard as { id?: unknown; title?: unknown; description?: unknown; priority?: unknown; dueDate?: unknown };
      if (typeof c.id !== 'string' || typeof c.title !== 'string') return null;
      cards.push({
        id: c.id,
        title: c.title,
        description: typeof c.description === 'string' ? c.description : '',
        priority: isValidPriority(c.priority) ? c.priority : 'Medium',
        dueDate: typeof c.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.dueDate) ? c.dueDate : null,
      });
    }
    columns.push({ id: col.id, title: col.title, cards });
  }
  return { columns };
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function findCard(state: BoardState, cardId: string): { columnId: string; index: number } | null {
  for (const col of state.columns) {
    const index = col.cards.findIndex((c) => c.id === cardId);
    if (index !== -1) return { columnId: col.id, index };
  }
  return null;
}

export function findColumn(state: BoardState, columnId: string): Column | null {
  return state.columns.find((c) => c.id === columnId) ?? null;
}

/** A column is considered the "Done" column when its title is "done" (case-insensitive). */
export function isDoneColumn(column: Column): boolean {
  return column.title.trim().toLowerCase() === 'done';
}

/** Cards of a column visible after the search query and priority filter. */
export function filterCards(cards: Card[], query: string, priority: Priority | 'All'): Card[] {
  const q = query.trim().toLowerCase();
  return cards.filter((card) => {
    if (priority !== 'All' && card.priority !== priority) return false;
    if (q && !card.title.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function computeStats(state: BoardState, today: string = todayISO()): BoardStats {
  let total = 0;
  let overdue = 0;
  let done = 0;
  for (const col of state.columns) {
    for (const card of col.cards) {
      total += 1;
      if (isOverdue(card, today)) overdue += 1;
    }
    if (isDoneColumn(col)) done += col.cards.length;
  }
  const completionRate = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, overdue, done, completionRate };
}

// ---------------------------------------------------------------------------
// Mutations (all return new state)
// ---------------------------------------------------------------------------

export function addColumn(state: BoardState, title: string): BoardState {
  const trimmed = title.trim();
  if (!trimmed) return state;
  const next = clone(state);
  next.columns.push({ id: uid(), title: trimmed, cards: [] });
  return next;
}

export function renameColumn(state: BoardState, columnId: string, title: string): BoardState {
  const trimmed = title.trim();
  if (!trimmed) return state;
  const next = clone(state);
  const col = next.columns.find((c) => c.id === columnId);
  if (!col) return state;
  col.title = trimmed;
  return next;
}

/** Delete a column — only allowed when the column is empty. Returns null when refused. */
export function deleteColumn(state: BoardState, columnId: string): BoardState | null {
  const col = findColumn(state, columnId);
  if (!col || col.cards.length > 0) return null;
  const next = clone(state);
  next.columns = next.columns.filter((c) => c.id !== columnId);
  return next;
}

export function addCard(state: BoardState, columnId: string, card: Omit<Card, 'id'>): BoardState {
  const next = clone(state);
  const col = next.columns.find((c) => c.id === columnId);
  if (!col) return state;
  col.cards.push({ ...card, title: card.title.trim(), id: uid() });
  return next;
}

export function updateCard(state: BoardState, cardId: string, patch: Partial<Omit<Card, 'id'>>): BoardState {
  const next = clone(state);
  const found = findCard(next, cardId);
  if (!found) return state;
  const col = next.columns.find((c) => c.id === found.columnId)!;
  const card = col.cards[found.index];
  if (patch.title !== undefined) card.title = patch.title.trim();
  if (patch.description !== undefined) card.description = patch.description;
  if (patch.priority !== undefined) card.priority = patch.priority;
  if (patch.dueDate !== undefined) card.dueDate = patch.dueDate;
  return next;
}

export function deleteCard(state: BoardState, cardId: string): BoardState {
  const next = clone(state);
  for (const col of next.columns) {
    col.cards = col.cards.filter((c) => c.id !== cardId);
  }
  return next;
}

/**
 * Move a card to `targetColumnId` at insertion index `targetIndex`.
 * Works both across columns and within the same column (reorder).
 */
export function moveCard(state: BoardState, cardId: string, targetColumnId: string, targetIndex: number): BoardState | null {
  const found = findCard(state, cardId);
  const target = findColumn(state, targetColumnId);
  if (!found || !target) return null;

  const next = clone(state);
  const source = next.columns.find((c) => c.id === found.columnId)!;
  const [card] = source.cards.splice(found.index, 1);

  const dest = next.columns.find((c) => c.id === targetColumnId)!;
  // Adjust index when removing an earlier card in the same column.
  let index = targetIndex;
  if (found.columnId === targetColumnId && found.index < targetIndex) index -= 1;
  index = Math.max(0, Math.min(index, dest.cards.length));
  dest.cards.splice(index, 0, card);
  return next;
}
