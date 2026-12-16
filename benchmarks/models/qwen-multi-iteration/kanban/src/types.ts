// ============================================================
// Shared domain types for the Kanban board.
// ============================================================

/** Card priority levels. */
export type Priority = 'low' | 'medium' | 'high';

/** All priorities in display order (used to build selects). */
export const PRIORITIES: readonly Priority[] = ['low', 'medium', 'high'];

/** Human-readable labels for each priority. */
export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

/** A single task card. `description`/`dueDate` are '' when unset. */
export interface Card {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  /** ISO date (YYYY-MM-DD) or '' when no due date is set. */
  dueDate: string;
}

/** A column holding an ordered list of cards. */
export interface Column {
  id: string;
  title: string;
  cards: Card[];
}

/** The complete board state (what gets persisted). */
export interface BoardState {
  columns: Column[];
}

/** Id of the default "Done" column. */
export const DONE_COLUMN_ID = 'done';
