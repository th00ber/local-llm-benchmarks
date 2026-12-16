// ============================================================
// State: pure, immutable board operations.
// Every function returns a NEW BoardState; when an operation is
// not applicable (unknown id, invalid input…) it returns the
// SAME state reference so callers can detect no-ops.
// ============================================================
import { addDaysISO } from './dates';
import type { BoardState, Card, Column, Priority } from './types';
import { DONE_COLUMN_ID } from './types';

// ------------------------------------------------------------
// Id generation (crypto.randomUUID with a safe fallback)
// ------------------------------------------------------------
let uidCounter = 0;

/** Generate a reasonably unique id. */
export function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

// ------------------------------------------------------------
// Factories
// ------------------------------------------------------------

/** Build a Card from partial user input (normalizes optional fields). */
export function createCard(data: {
  title: string;
  description?: string;
  priority?: Priority;
  dueDate?: string;
}): Card {
  return {
    id: uid('card'),
    title: data.title.trim(),
    description: (data.description ?? '').trim(),
    priority: data.priority ?? 'medium',
    dueDate: data.dueDate ?? '',
  };
}

/** Build a Column. */
export function createColumn(title: string, cards: Card[] = [], id?: string): Column {
  return { id: id ?? uid('col'), title: title.trim(), cards };
}

/** The four default columns. */
export const DEFAULT_COLUMN_TITLES = ['Backlog', 'To Do', 'In Progress', 'Done'] as const;

/**
 * Initial board state with a small set of example cards spread
 * across all four default columns (used when nothing is saved).
 */
export function createInitialState(): BoardState {
  const backlog: Card[] = [
    createCard({ title: 'Write project documentation', description: 'Draft the README and API notes.', priority: 'low' }),
    createCard({ title: 'Research charting libraries', priority: 'medium' }),
  ];
  const todo: Card[] = [
    // One intentionally overdue card so the ⚠️ styling is visible.
    createCard({ title: 'Fix login redirect bug', description: 'Users land on a blank page after SSO.', priority: 'high', dueDate: addDaysISO(-1) }),
    createCard({ title: 'Update onboarding checklist', priority: 'medium', dueDate: addDaysISO(3) }),
  ];
  const inProgress: Card[] = [
    createCard({ title: 'Implement drag & drop', description: 'Native HTML5 DnD for cards and columns.', priority: 'high', dueDate: addDaysISO(2) }),
  ];
  const done: Card[] = [
    createCard({ title: 'Set up repository', priority: 'low' }),
    createCard({ title: 'Design board layout', description: 'Glassmorphism dark theme mockup approved.', priority: 'medium' }),
  ];

  return {
    columns: [
      createColumn('Backlog', backlog, 'backlog'),
      createColumn('To Do', todo, 'todo'),
      createColumn('In Progress', inProgress, 'inprogress'),
      createColumn('Done', done, DONE_COLUMN_ID),
    ],
  };
}

/** True for the column that counts as "done" (by id or by title). */
export function isDoneColumn(col: Column): boolean {
  return col.id === DONE_COLUMN_ID || col.title.trim().toLowerCase() === 'done';
}

// ------------------------------------------------------------
// Column operations
// ------------------------------------------------------------

/** Append a new custom column. No-op for blank titles / unknown state. */
export function addColumn(state: BoardState, title: string): BoardState {
  const t = title.trim();
  if (!t) return state;
  return { ...state, columns: [...state.columns, createColumn(t)] };
}

/** Rename a column. No-op for blank titles or unknown ids. */
export function renameColumn(state: BoardState, columnId: string, title: string): BoardState {
  const t = title.trim();
  if (!t) return state;
  let changed = false;
  const columns = state.columns.map((c) => {
    if (c.id !== columnId || c.title === t) return c;
    changed = true;
    return createColumn(t, c.cards, c.id);
  });
  return changed ? { ...state, columns } : state;
}

/** Delete a column — only allowed when it is EMPTY. */
export function deleteColumn(state: BoardState, columnId: string): BoardState {
  const col = state.columns.find((c) => c.id === columnId);
  if (!col || col.cards.length > 0) return state; // refuse non-empty / unknown
  return { ...state, columns: state.columns.filter((c) => c.id !== columnId) };
}

// ------------------------------------------------------------
// Card operations
// ------------------------------------------------------------

/** Append a card at the end of a column. */
export function addCard(
  state: BoardState,
  columnId: string,
  data: { title: string; description?: string; priority?: Priority; dueDate?: string },
): BoardState {
  if (!data.title.trim()) return state;
  const idx = state.columns.findIndex((c) => c.id === columnId);
  if (idx === -1) return state;
  const card = createCard(data);
  const columns = state.columns.map((c, i) => (i === idx ? { ...c, cards: [...c.cards, card] } : c));
  return { ...state, columns };
}

/** Delete a card wherever it lives. No-op when the id is unknown. */
export function deleteCard(state: BoardState, cardId: string): BoardState {
  let found = false;
  const columns = state.columns.map((c) => {
    if (!c.cards.some((k) => k.id === cardId)) return c;
    found = true;
    return { ...c, cards: c.cards.filter((k) => k.id !== cardId) };
  });
  return found ? { ...state, columns } : state;
}

/**
 * Move a card to position `toIndex` of the target column.
 * Handles both cross-column moves and same-column reordering
 * (the index is interpreted on the array AFTER removal).
 */
export function moveCard(state: BoardState, cardId: string, toColumnId: string, toIndex: number): BoardState {
  let fromColIdx = -1;
  let fromCardIdx = -1;
  state.columns.forEach((c, i) => {
    const j = c.cards.findIndex((k) => k.id === cardId);
    if (j !== -1) {
      fromColIdx = i;
      fromCardIdx = j;
    }
  });
  const toColIdx = state.columns.findIndex((c) => c.id === toColumnId);
  if (fromColIdx === -1 || toColIdx === -1) return state;

  const columns = state.columns.map((c) => ({ ...c, cards: [...c.cards] }));
  const [card] = columns[fromColIdx].cards.splice(fromCardIdx, 1);

  // When reordering within the same column and moving "down",
  // the removal shifted every later index one position up.
  let insertAt = toIndex;
  if (fromColIdx === toColIdx && fromCardIdx < toIndex) insertAt -= 1;
  insertAt = Math.max(0, Math.min(insertAt, columns[toColIdx].cards.length));

  columns[toColIdx].cards.splice(insertAt, 0, card);
  return { ...state, columns };
}

/**
 * Move a card so it lands directly BEFORE `beforeCardId` in the target
 * column (or at the end when beforeCardId is null). This is what the
 * drag & drop layer uses: it only knows the visible neighbour.
 */
export function moveCardBefore(
  state: BoardState,
  cardId: string,
  toColumnId: string,
  beforeCardId: string | null,
): BoardState {
  const col = state.columns.find((c) => c.id === toColumnId);
  if (!col) return state;
  if (beforeCardId === cardId) return state; // dropping onto itself — no-op

  let toIndex = col.cards.length; // append at the end by default
  if (beforeCardId !== null) {
    const i = col.cards.findIndex((k) => k.id === beforeCardId);
    if (i === -1) return state; // target neighbour vanished — no-op
    toIndex = i;
  }
  return moveCard(state, cardId, toColumnId, toIndex);
}
