// ============================================================
// Persistence — localStorage save / restore (with validation)
// ============================================================

import type { BoardState } from './types';
import { isValidPriority } from './store';

export const STATE_KEY = 'kanban-board-state-v1';
export const THEME_KEY = 'kanban-board-theme-v1';

/** Save the whole board state. */
export function saveState(state: BoardState): void {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

/** Load and validate the saved state. Returns null when absent/invalid. */
export function loadState(): BoardState | null {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return null;
    return validateState(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Structural validation + sanitation of unknown parsed data. */
function validateState(parsed: unknown): BoardState | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const data = parsed as Record<string, unknown>;
  if (!Array.isArray(data.columns) || !Array.isArray(data.cards)) return null;

  const columns = (data.columns as unknown[])
    .filter(
      (c): c is { id: string; title: string } =>
        !!c && typeof c === 'object' && typeof (c as { id?: unknown }).id === 'string' &&
        typeof (c as { title?: unknown }).title === 'string' && (c as { title: string }).title.trim() !== '',
    )
    .map((c) => ({ id: c.id, title: c.title }));
  if (columns.length === 0) return null;

  const colIds = new Set(columns.map((c) => c.id));
  const cards = (data.cards as unknown[])
    .filter(
      (c): c is {
        id: string; columnId: string; title: string; description: string;
        priority: string; dueDate: string | null; createdAt?: number;
      } =>
        !!c && typeof c === 'object' && typeof (c as { id?: unknown }).id === 'string' &&
        typeof (c as { columnId?: unknown }).columnId === 'string' && colIds.has((c as { columnId: string }).columnId) &&
        typeof (c as { title?: unknown }).title === 'string' && (c as { title: string }).title.trim() !== '',
    )
    .map((c) => ({
      id: c.id,
      columnId: c.columnId,
      title: c.title,
      description: typeof c.description === 'string' ? c.description : '',
      priority: isValidPriority(c.priority) ? c.priority : 'Medium',
      dueDate: /^\d{4}-\d{2}-\d{2}$/.test(c.dueDate ?? '') ? c.dueDate : null,
      createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
    }));

  const doneColumnId = columns.some((c) => c.id === data.doneColumnId)
    ? (data.doneColumnId as string)
    : null;

  return { columns, cards, doneColumnId };
}

export function loadTheme(): 'dark' | 'light' | null {
  const raw = localStorage.getItem(THEME_KEY);
  return raw === 'dark' || raw === 'light' ? raw : null;
}

export function saveTheme(theme: 'dark' | 'light'): void {
  localStorage.setItem(THEME_KEY, theme);
}
