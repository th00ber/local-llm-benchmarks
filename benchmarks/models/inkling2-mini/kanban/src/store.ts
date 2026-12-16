// ============================================================
// Store — pure, testable board logic (no DOM access)
// ============================================================

import type { BoardState, Card, Column, Filters, Priority, Stats } from './types';
import { PRIORITIES } from './types';

/** Simple unique id generator (random enough for local-only state). */
export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Today's date as YYYY-MM-DD (local time). */
export function todayISO(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** A card is overdue when its due date is strictly before today. */
export function isOverdue(card: Card, today = todayISO()): boolean {
  return card.dueDate !== null && card.dueDate < today;
}

function makeColumn(title: string, id?: string): Column {
  return { id: id ?? uid(), title };
}

function makeCard(
  columnId: string,
  title: string,
  description = '',
  priority: Priority = 'Medium',
  dueDate: string | null = null,
): Card {
  return { id: uid(), columnId, title, description, priority, dueDate, createdAt: Date.now() };
}

/** Build the default board with 4 columns and a few example cards. */
export function seedBoard(): BoardState {
  const backlog = makeColumn('Backlog', 'col-backlog');
  const todo = makeColumn('To Do', 'col-todo');
  const inProgress = makeColumn('In Progress', 'col-in-progress');
  const done = makeColumn('Done', 'col-done');
  const columns = [backlog, todo, inProgress, done];

  const ahead = new Date();
  ahead.setDate(ahead.getDate() + 3);
  const aheadStr = todayISO(ahead);
  const past = new Date();
  past.setDate(past.getDate() - 2);
  const pastStr = todayISO(past);

  const cards: Card[] = [
    makeCard(backlog.id, 'Research design inspirations', 'Collect references for the dark theme.', 'Low', null),
    makeCard(backlog.id, 'Write project brief', '', 'Medium', null),
    makeCard(todo.id, 'Build kanban board UI', 'Implement the four-column layout.', 'High', aheadStr),
    makeCard(todo.id, 'Set up tests', 'Vitest coverage for core behaviour.', 'Medium', null),
    makeCard(inProgress.id, 'Drag & drop reordering', 'Native HTML5 DnD between columns.', 'High', aheadStr),
    makeCard(done.id, 'Define data model', 'Columns, cards, priorities, due dates.', 'Low', pastStr),
  ];

  return { columns, cards, doneColumnId: done.id };
}

// --- Column operations --------------------------------------

export function addColumn(state: BoardState, title: string): BoardState {
  const trimmed = title.trim();
  if (!trimmed) return state;
  return { ...state, columns: [...state.columns, makeColumn(trimmed)] };
}

export function renameColumn(state: BoardState, id: string, title: string): BoardState {
  const trimmed = title.trim();
  if (!trimmed) return state;
  return {
    ...state,
    columns: state.columns.map((c) => (c.id === id ? { ...c, title: trimmed } : c)),
  };
}

/**
 * Delete a column. Only allowed when the column is empty.
 * Returns the unchanged state if the column is refused.
 */
export function deleteColumn(state: BoardState, id: string): BoardState {
  const column = state.columns.find((c) => c.id === id);
  if (!column) return state;
  if (state.cards.some((c) => c.columnId === id)) return state; // refuse: not empty
  return {
    ...state,
    columns: state.columns.filter((c) => c.id !== id),
    doneColumnId: state.doneColumnId === id ? null : state.doneColumnId,
  };
}

// --- Card operations ----------------------------------------

export function addCard(
  state: BoardState,
  columnId: string,
  input: { title: string; description?: string; priority?: Priority; dueDate?: string | null },
): BoardState {
  const title = input.title.trim();
  if (!title) return state;
  if (!state.columns.some((c) => c.id === columnId)) return state;
  const card = makeCard(
    columnId,
    title,
    input.description?.trim() ?? '',
    input.priority ?? 'Medium',
    input.dueDate ?? null,
  );
  return { ...state, cards: [...state.cards, card] };
}

export function deleteCard(state: BoardState, id: string): BoardState {
  return { ...state, cards: state.cards.filter((c) => c.id !== id) };
}

/**
 * Move a card into `targetColumnId` at `targetIndex`.
 * `targetIndex` is the index within the target column's card list (after
 * removing the dragged card). The card's position relative to other columns
 * is preserved.
 */
export function moveCard(
  state: BoardState,
  cardId: string,
  targetColumnId: string,
  targetIndex: number,
): BoardState {
  const card = state.cards.find((c) => c.id === cardId);
  if (!card) return state;
  if (!state.columns.some((c) => c.id === targetColumnId)) return state;

  const rest = state.cards.filter((c) => c.id !== cardId);
  const targetIndices: number[] = [];
  rest.forEach((c, i) => {
    if (c.columnId === targetColumnId) targetIndices.push(i);
  });

  const idx = Math.max(0, Math.min(targetIndex, targetIndices.length));
  const insertAt = idx >= targetIndices.length ? rest.length : targetIndices[idx];

  const newCard: Card = { ...card, columnId: targetColumnId };
  const newCards = [...rest.slice(0, insertAt), newCard, ...rest.slice(insertAt)];
  return { ...state, cards: newCards };
}

// --- Filtering & stats ---------------------------------------

/** Return ids of cards visible under the given search + priority filter. */
export function visibleCardIds(state: BoardState, filters: Filters): Set<string> {
  const q = filters.search.trim().toLowerCase();
  const ids = new Set<string>();
  for (const card of state.cards) {
    if (filters.priority !== 'All' && card.priority !== filters.priority) continue;
    if (q && !card.title.toLowerCase().includes(q)) continue;
    ids.add(card.id);
  }
  return ids;
}

export function computeStats(state: BoardState, today = todayISO()): Stats {
  const total = state.cards.length;
  const overdue = state.cards.filter((c) => isOverdue(c, today)).length;
  const done = state.doneColumnId
    ? state.cards.filter((c) => c.columnId === state.doneColumnId).length
    : 0;
  return {
    total,
    overdue,
    done,
    completionRate: total === 0 ? 0 : Math.round((done / total) * 100),
  };
}

export function cardsInColumn(state: BoardState, columnId: string): Card[] {
  return state.cards.filter((c) => c.columnId === columnId);
}

export function isValidPriority(value: string): value is Priority {
  return (PRIORITIES as string[]).includes(value);
}
