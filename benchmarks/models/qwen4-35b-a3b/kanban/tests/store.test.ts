// ============================================================
// Tests — BoardStore: column/card operations, drag & drop move
// semantics, and automatic localStorage persistence.
// ============================================================

import { describe, it, expect, beforeEach } from 'vitest';
import { BoardStore } from '../src/store';
import { STORAGE_KEY, createDefaultState } from '../src/logic';
import type { StorageLike } from '../src/types';

/** In-memory fake implementing the StorageLike interface. */
class FakeStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

let storage: FakeStorage;
let store: BoardStore;

beforeEach(() => {
  storage = new FakeStorage();
  store = new BoardStore({ storage, initial: createDefaultState() });
});

// ------------------------------------------------------------
describe('column operations', () => {
  it('adds a column', () => {
    const before = store.state.columns.length;
    const column = store.addColumn('Review');
    expect(store.state.columns.length).toBe(before + 1);
    expect(column.name).toBe('Review');
    expect(store.findColumn(column.id)).toBeDefined();
  });

  it('falls back to "New Column" for an empty name', () => {
    const column = store.addColumn('   ');
    expect(column.name).toBe('New Column');
  });

  it('renames a column', () => {
    const column = store.state.columns[0];
    expect(store.renameColumn(column.id, 'Backlog v2')).toBe(true);
    expect(store.findColumn(column.id)?.name).toBe('Backlog v2');
  });

  it('refuses to rename to an empty name or unknown id', () => {
    const column = store.state.columns[0];
    expect(store.renameColumn(column.id, '  ')).toBe(false);
    expect(store.renameColumn('missing', 'x')).toBe(false);
  });

  it('deletes an empty column', () => {
    const column = store.addColumn('Temp');
    expect(store.deleteColumn(column.id)).toBe(true);
    expect(store.findColumn(column.id)).toBeUndefined();
  });

  it('refuses to delete a non-empty column', () => {
    const column = store.state.columns.find((c) => c.cards.length > 0)!;
    expect(store.deleteColumn(column.id)).toBe(false);
    expect(store.findColumn(column.id)).toBeDefined();
  });
});

// ------------------------------------------------------------
describe('card operations', () => {
  it('adds a card to a column', () => {
    const column = store.state.columns[1];
    const card = store.addCard(column.id, { title: 'New task', priority: 'High', dueDate: '2030-01-01' });
    expect(card).not.toBeNull();
    expect(column.cards).toContain(card);
    expect(card!.priority).toBe('High');
    expect(card!.description).toBe('');
  });

  it('requires a non-empty title', () => {
    const column = store.state.columns[0];
    expect(store.addCard(column.id, { title: '' })).toBeNull();
    expect(store.addCard(column.id, { title: '   ' })).toBeNull();
    expect(column.cards.some((c) => c.title.trim() === '')).toBe(false);
  });

  it('defaults priority to Medium', () => {
    const column = store.state.columns[0];
    const card = store.addCard(column.id, { title: 'x' });
    expect(card!.priority).toBe('Medium');
  });

  it('deletes a card', () => {
    const column = store.state.columns[0];
    const card = column.cards[0];
    expect(store.deleteCard(card.id)).toBe(true);
    expect(store.findCard(card.id)).toBeNull();
    expect(store.deleteCard('missing')).toBe(false);
  });
});

// ------------------------------------------------------------
describe('moveCard (drag & drop semantics)', () => {
  it('moves a card between columns at the given index', () => {
    const [a, b] = store.state.columns;
    const card = a.cards[0];
    expect(store.moveCard(card.id, b.id, 0)).toBe(true);
    expect(a.cards).not.toContain(card);
    expect(b.cards[0]).toBe(card);
  });

  it('clamps out-of-range indices', () => {
    const [a, b] = store.state.columns;
    const card = a.cards[0];
    store.moveCard(card.id, b.id, 999);
    expect(b.cards[b.cards.length - 1]).toBe(card);
    store.moveCard(card.id, b.id, -5);
    expect(b.cards[0]).toBe(card);
  });

  it('reorders cards within the same column (moving down)', () => {
    const column = store.state.columns[1]; // "To Do" with 2 cards
    column.cards = [
      store.addCard(column.id, { title: 'A' })!,
      store.addCard(column.id, { title: 'B' })!,
      store.addCard(column.id, { title: 'C' })!,
    ];
    // Move A (index 0) to position 2 → B, A, C
    expect(store.moveCard(column.cards[0].id, column.id, 2)).toBe(true);
    expect(column.cards.map((c) => c.title)).toEqual(['B', 'A', 'C']);
  });

  it('reorders cards within the same column (moving up)', () => {
    const column = store.state.columns[1];
    column.cards = [
      store.addCard(column.id, { title: 'A' })!,
      store.addCard(column.id, { title: 'B' })!,
      store.addCard(column.id, { title: 'C' })!,
    ];
    // Move C (index 2) to position 0 → C, A, B
    expect(store.moveCard(column.cards[2].id, column.id, 0)).toBe(true);
    expect(column.cards.map((c) => c.title)).toEqual(['C', 'A', 'B']);
  });

  it('returns false for unknown card or column', () => {
    const column = store.state.columns[0];
    expect(store.moveCard('missing', column.id, 0)).toBe(false);
    expect(store.moveCard(column.cards[0].id, 'missing', 0)).toBe(false);
  });
});

// ------------------------------------------------------------
describe('persistence', () => {
  it('saves the state to storage after every mutation', () => {
    const column = store.state.columns[0];
    store.addCard(column.id, { title: 'persisted' });
    const saved = JSON.parse(storage.getItem(STORAGE_KEY)!);
    expect(saved.columns[0].cards.map((c: { title: string }) => c.title)).toContain(
      'persisted',
    );
  });

  it('notifies subscribers on changes', () => {
    let calls = 0;
    store.subscribe(() => calls++);
    const column = store.state.columns[0];
    store.addCard(column.id, { title: 'x' });
    store.renameColumn(column.id, 'Renamed');
    expect(calls).toBe(2);
  });

  it('unsubscribes correctly', () => {
    let calls = 0;
    const unsubscribe = store.subscribe(() => calls++);
    unsubscribe();
    store.addColumn('Nope');
    expect(calls).toBe(0);
  });

  it('restores a saved board on construction', () => {
    const column = store.state.columns[0];
    store.addCard(column.id, { title: 'saved card' });

    const reopened = new BoardStore({ storage });
    const all = reopened.state.columns.flatMap((c) => c.cards);
    expect(all.map((c) => c.title)).toContain('saved card');
  });

  it('falls back to the default state when nothing is saved', () => {
    const fresh = new BoardStore({ storage: new FakeStorage() });
    expect(fresh.state.columns.map((c) => c.name)).toEqual([
      'Backlog',
      'To Do',
      'In Progress',
      'Done',
    ]);
  });

  it('falls back to the default state when the saved data is corrupted', () => {
    storage.setItem(STORAGE_KEY, '{broken json');
    const fresh = new BoardStore({ storage });
    expect(fresh.state.columns.length).toBe(4);
  });

  it('works without any storage (no crash)', () => {
    const noStorage = new BoardStore({ storage: null, initial: createDefaultState() });
    const column = noStorage.state.columns[0];
    expect(() => noStorage.addCard(column.id, { title: 'ok' })).not.toThrow();
  });
});