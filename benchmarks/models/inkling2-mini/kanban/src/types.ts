// ============================================================
// Types — shared data model for the Kanban board
// ============================================================

export type Priority = 'Low' | 'Medium' | 'High';

export const PRIORITIES: Priority[] = ['Low', 'Medium', 'High'];

export interface Card {
  id: string;
  columnId: string;
  title: string;
  description: string;
  priority: Priority;
  /** ISO date string (YYYY-MM-DD) or null */
  dueDate: string | null;
  createdAt: number;
}

export interface Column {
  id: string;
  title: string;
}

export interface BoardState {
  columns: Column[];
  cards: Card[];
  /** Id of the column used as "Done" for the statistics bar */
  doneColumnId: string | null;
}

export interface Filters {
  search: string;
  priority: Priority | 'All';
}

export interface Stats {
  total: number;
  overdue: number;
  done: number;
  completionRate: number; // 0..100
}
