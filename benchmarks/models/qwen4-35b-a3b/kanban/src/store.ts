// ============================================================
// Store — central board state with mutation operations and
// automatic persistence to localStorage after every change.
// ============================================================

import type { BoardState, Card, CardInput, Column, Priority, StorageLike } from './types';
import { loadState, saveState, uid } from './logic';

export class BoardStore {
  state: BoardState;

  private storage: StorageLike | null;
  private listeners = new Set<() => void>();

  constructor(options: { storage?: StorageLike | null; initial?: BoardState } = {}) {
    this.storage = options.storage ?? null;
    this.state = options.initial ?? (this.storage ? loadState(this.storage) : { columns: [] });
  }

  // ------------------------------------------------------------
  // Subscription / notification
  // ------------------------------------------------------------

  /** Registers a change listener. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    if (this.storage) saveState(this.storage, this.state);
    for (const listener of this.listeners) listener();
  }

  // ------------------------------------------------------------
  // Lookup helpers
  // ------------------------------------------------------------

  findCard(cardId: string): { card: Card; column: Column } | null {
    for (const column of this.state.columns) {
      const card = column.cards.find((c) => c.id === cardId);
      if (card) return { card, column };
    }
    return null;
  }

  findColumn(columnId: string): Column | undefined {
    return this.state.columns.find((c) => c.id === columnId);
  }

  // ------------------------------------------------------------
  // Column operations
  // ------------------------------------------------------------

  addColumn(name: string): Column {
    const column: Column = { id: uid('col'), name: name.trim() || 'New Column', cards: [] };
    this.state.columns.push(column);
    this.notify();
    return column;
  }

  renameColumn(columnId: string, name: string): boolean {
    const column = this.findColumn(columnId);
    if (!column) return false;
    const trimmed = name.trim();
    if (trimmed === '' || trimmed === column.name) return false;
    column.name = trimmed;
    this.notify();
    return true;
  }

  /** Deletes a column only when it is empty. Returns false otherwise. */
  deleteColumn(columnId: string): boolean {
    const index = this.state.columns.findIndex((c) => c.id === columnId);
    if (index === -1) return false;
    if (this.state.columns[index].cards.length > 0) return false;
    this.state.columns.splice(index, 1);
    this.notify();
    return true;
  }

  // ------------------------------------------------------------
  // Card operations
  // ------------------------------------------------------------

  /** Adds a card; the title is required. Returns null when invalid. */
  addCard(columnId: string, input: CardInput): Card | null {
    const column = this.findColumn(columnId);
    const title = (input.title ?? '').trim();
    if (!column || title === '') return null;
    const card: Card = {
      id: uid('card'),
      title,
      description: (input.description ?? '').trim(),
      priority: (input.priority ?? 'Medium') as Priority,
      dueDate: input.dueDate ?? '',
    };
    column.cards.push(card);
    this.notify();
    return card;
  }

  deleteCard(cardId: string): boolean {
    const found = this.findCard(cardId);
    if (!found) return false;
    const { column } = found;
    column.cards = column.cards.filter((c) => c.id !== cardId);
    this.notify();
    return true;
  }

  /**
   * Moves a card to `targetColumnId` at position `targetIndex`
   * (index computed against the *current* list, before removal).
   * Returns false when the card or column does not exist.
   */
  moveCard(cardId: string, targetColumnId: string, targetIndex: number): boolean {
    const found = this.findCard(cardId);
    const target = this.findColumn(targetColumnId);
    if (!found || !target) return false;

    const { card, column: source } = found;
    const oldIndex = source.cards.findIndex((c) => c.id === cardId);
    const sameColumn = source.id === target.id;

    // Remove first, then adjust the index for same-column moves
    // (indices shift down by one after the removal).
    source.cards.splice(oldIndex, 1);
    let index = targetIndex;
    if (sameColumn && oldIndex < targetIndex) index -= 1;
    index = Math.max(0, Math.min(index, target.cards.length));
    target.cards.splice(index, 0, card);

    this.notify();
    return true;
  }
}