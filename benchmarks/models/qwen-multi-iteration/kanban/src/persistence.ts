// ============================================================
// Persistence: save/restore the whole board state in localStorage.
// A `Storage`-like object is injected so the logic stays pure and
// unit-testable (the browser passes window.localStorage).
// ============================================================
import type { BoardState, Card, Column, Priority } from './types';
import { PRIORITIES } from './types';

export const STORAGE_KEY = 'kanban-board-state-v1';
export const THEME_KEY = 'kanban-theme-v1';

/** Minimal Storage interface (matches window.localStorage). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

// ------------------------------------------------------------
// Save
// ------------------------------------------------------------

/** Serialize the state and store it. Swallows quota errors. */
export function saveState(storage: KeyValueStorage, state: BoardState): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable — the board still works in memory.
  }
}

// ------------------------------------------------------------
// Load + validation
// ------------------------------------------------------------

/**
 * Restore a previously saved state. Returns null when nothing is
 * stored, the payload is not valid JSON, or it does not match the
 * expected shape (the caller then falls back to the initial state).
 */
export function loadState(storage: KeyValueStorage): BoardState | null {
  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (raw === null || raw.trim() === '') return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    return normalizeState(parsed);
  } catch {
    return null; // corrupted JSON → start fresh
  }
}

// ------------------------------------------------------------
// Shape validation / normalization (exported for tests)
// ------------------------------------------------------------

function isPriority(v: unknown): v is Priority {
  return typeof v === 'string' && (PRIORITIES as readonly string[]).includes(v);
}

/**
 * Validate an arbitrary value and normalize it into a BoardState.
 * Missing optional card fields are filled with safe defaults;
 * any structural problem makes the whole payload invalid (null).
 */
export function normalizeState(value: unknown): BoardState | null {
  if (typeof value !== 'object' || value === null) return null;
  const columns = (value as Record<string, unknown>).columns;
  if (!Array.isArray(columns)) return null;

  const outColumns: Column[] = [];
  for (const rawCol of columns) {
    if (typeof rawCol !== 'object' || rawCol === null) return null;
    const col = rawCol as Record<string, unknown>;
    if (typeof col.id !== 'string' || typeof col.title !== 'string') return null;
    if (!Array.isArray(col.cards)) return null;

    const cards: Card[] = [];
    for (const rawCard of col.cards) {
      if (typeof rawCard !== 'object' || rawCard === null) return null;
      const card = rawCard as Record<string, unknown>;
      if (typeof card.id !== 'string' || typeof card.title !== 'string') return null;
      if (!isPriority(card.priority)) return null;
      cards.push({
        id: card.id,
        title: card.title,
        description: typeof card.description === 'string' ? card.description : '',
        dueDate: typeof card.dueDate === 'string' ? card.dueDate : '',
        priority: card.priority, // already validated by isPriority()
      });
    }
    outColumns.push({ id: col.id, title: col.title, cards });
  }
  return { columns: outColumns };
}
