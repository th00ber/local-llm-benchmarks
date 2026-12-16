/**
 * Persistence layer — localStorage read/write of the board state and theme.
 * All functions are defensive: corrupted payloads are ignored.
 */
import { validateState } from './board';
import type { BoardState } from './types';

const STORAGE_KEY = 'kanban-board-state';
const THEME_KEY = 'kanban-board-theme';

export type Theme = 'dark' | 'light';

function storage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // Access denied (private mode, etc.) — fall through to null.
  }
  return null;
}

export function loadState(): BoardState | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;
    return validateState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveState(state: BoardState): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Quota exceeded or unavailable — ignore silently.
  }
}

export function loadTheme(): Theme {
  const store = storage();
  if (!store) return 'dark';
  try {
    return store.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: Theme): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}
