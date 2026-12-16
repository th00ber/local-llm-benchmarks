/** Shared domain types for the Kanban board. */

export type Priority = 'Low' | 'Medium' | 'High';

export interface Card {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  /** ISO date string (YYYY-MM-DD) or null when no due date. */
  dueDate: string | null;
}

export interface Column {
  id: string;
  title: string;
  cards: Card[];
}

export interface BoardState {
  columns: Column[];
}

export interface BoardStats {
  total: number;
  overdue: number;
  done: number;
  /** Completion rate as a percentage (0-100). */
  completionRate: number;
}
