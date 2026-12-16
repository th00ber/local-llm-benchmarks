// Types for Kanban board state management

export type Priority = 'Low' | 'Medium' | 'High';

export interface Card {
  id: string;
  title: string;
  description?: string;
  priority: Priority;
  dueDate?: string; // ISO date string YYYY-MM-DD
  columnId: string;
}

export interface Column {
  id: string;
  title: string;
  cardIds: string[];
}

export interface KanbanState {
  columns: Column[];
  cards: Record<string, Card>;
}

export interface Filters {
  search: string;
  priority: Priority | 'All';
}
