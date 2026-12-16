// State management for Kanban board

import { KanbanState, Column, Card, Priority } from './types';

const STORAGE_KEY = 'kanban-board-state';
const DEFAULT_COLUMNS = ['Backlog', 'To Do', 'In Progress', 'Done'];

export class KanbanStore {
  private state: KanbanState;
  private listeners: Set<() => void> = new Set();

  constructor() {
    this.state = this.loadFromStorage() || this.createDefaultState();
    this.saveToStorage();
  }

  getState(): KanbanState {
    return JSON.parse(JSON.stringify(this.state));
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach(l => l());
    this.saveToStorage();
  }

  private saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (e) {
      console.error('Failed to save state', e);
    }
  }

  private loadFromStorage(): KanbanState | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      console.error('Failed to load state', e);
      return null;
    }
  }

  private createDefaultState(): KanbanState {
    const columns: Column[] = DEFAULT_COLUMNS.map((title, i) => ({
      id: `col-${i}`,
      title,
      cardIds: []
    }));

    const cards: Record<string, Card> = {};
    const exampleCards: Array<{ title: string; desc?: string; priority: Priority; due?: string; col: number }> = [
      { title: 'Setup project structure', priority: 'High', due: this.addDays(2), col: 1 },
      { title: 'Design UI mockups', priority: 'Medium', due: this.addDays(-1), col: 0 },
      { title: 'Implement drag & drop', priority: 'High', due: this.addDays(5), col: 2 },
      { title: 'Write tests', priority: 'Low', desc: 'Unit tests for state management', col: 1 },
      { title: 'Deploy to production', priority: 'Medium', col: 3 },
    ];

    exampleCards.forEach((ex, i) => {
      const id = `card-${i}`;
      const card: Card = {
        id,
        title: ex.title,
        description: ex.desc,
        priority: ex.priority,
        dueDate: ex.due,
        columnId: columns[ex.col].id
      };
      cards[id] = card;
      columns[ex.col].cardIds.push(id);
    });

    return { columns, cards };
  }

  private addDays(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
  }

  // Column operations
  addColumn(title: string): void {
    const id = `col-${Date.now()}`;
    this.state.columns.push({ id, title, cardIds: [] });
    this.notify();
  }

  renameColumn(id: string, title: string): void {
    const col = this.state.columns.find(c => c.id === id);
    if (col) {
      col.title = title;
      this.notify();
    }
  }

  deleteColumn(id: string): boolean {
    const col = this.state.columns.find(c => c.id === id);
    if (!col || col.cardIds.length > 0) return false;
    this.state.columns = this.state.columns.filter(c => c.id !== id);
    this.notify();
    return true;
  }

  // Card operations
  addCard(columnId: string, cardData: Omit<Card, 'id' | 'columnId'>): void {
    const id = `card-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const card: Card = { ...cardData, id, columnId };
    this.state.cards[id] = card;
    const col = this.state.columns.find(c => c.id === columnId);
    if (col) {
      col.cardIds.push(id);
      this.notify();
    }
  }

  updateCard(id: string, updates: Partial<Card>): void {
    const card = this.state.cards[id];
    if (!card) return;
    
    const oldColumnId = card.columnId;
    Object.assign(card, updates);
    
    // Handle column move
    if (updates.columnId && updates.columnId !== oldColumnId) {
      const oldCol = this.state.columns.find(c => c.id === oldColumnId);
      const newCol = this.state.columns.find(c => c.id === updates.columnId!);
      if (oldCol && newCol) {
        oldCol.cardIds = oldCol.cardIds.filter(cid => cid !== id);
        // Insert at end or at specific position
        if (!updates['insertIndex']) {
          newCol.cardIds.push(id);
        }
      }
    }
    
    this.notify();
  }

  deleteCard(id: string): void {
    const card = this.state.cards[id];
    if (!card) return;
    const col = this.state.columns.find(c => c.id === card.columnId);
    if (col) {
      col.cardIds = col.cardIds.filter(cid => cid !== id);
    }
    delete this.state.cards[id];
    this.notify();
  }

  moveCard(cardId: string, targetColumnId: string, targetIndex?: number): void {
    const card = this.state.cards[cardId];
    if (!card) return;
    
    const sourceCol = this.state.columns.find(c => c.id === card.columnId);
    const targetCol = this.state.columns.find(c => c.id === targetColumnId);
    if (!sourceCol || !targetCol) return;
    
    // Remove from source
    sourceCol.cardIds = sourceCol.cardIds.filter(id => id !== cardId);
    
    // Add to target
    if (targetIndex !== undefined && targetIndex >= 0) {
      targetCol.cardIds.splice(targetIndex, 0, cardId);
    } else {
      targetCol.cardIds.push(cardId);
    }
    
    card.columnId = targetColumnId;
    this.notify();
  }

  reorderCards(columnId: string, cardIds: string[]): void {
    const col = this.state.columns.find(c => c.id === columnId);
    if (col) {
      col.cardIds = cardIds;
      this.notify();
    }
  }
}
