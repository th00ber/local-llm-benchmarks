// ============================================================
// Types — shared domain model for the Kanban board
// ============================================================

export type Priority = 'Low' | 'Medium' | 'High';

export interface Card {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  /** ISO date string `YYYY-MM-DD`, empty string when no due date */
  dueDate: string;
}

export interface Column {
  id: string;
  name: string;
  cards: Card[];
}

export interface BoardState {
  columns: Column[];
}

/** Data accepted when creating a new card (id is generated) */
export interface CardInput {
  title: string;
  description?: string;
  priority?: Priority;
  dueDate?: string;
}

/** Minimal Storage interface so tests can inject a fake */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}