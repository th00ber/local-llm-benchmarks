import { describe, expect, it } from 'vitest';
import {
  loadState,
  normalizeState,
  saveState,
  STORAGE_KEY,
  type KeyValueStorage,
} from '../src/persistence';
import { createInitialState } from '../src/state';

/** Tiny in-memory Storage double (same interface as window.localStorage). */
class MemoryStorage implements KeyValueStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('saveState / loadState round-trip', () => {
  it('restores the exact state that was saved', () => {
    const storage = new MemoryStorage();
    const state = createInitialState();
    saveState(storage, state);
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(loadState(storage)).toEqual(state);
  });

  it('returns null when nothing has been saved', () => {
    expect(loadState(new MemoryStorage())).toBeNull();
  });

  it('returns null for corrupted JSON', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{ this is not json');
    expect(loadState(storage)).toBeNull();
  });

  it('overwrites the previous state on save', () => {
    const storage = new MemoryStorage();
    const first = createInitialState();
    saveState(storage, first);
    const second = { columns: [] };
    saveState(storage, second);
    expect(loadState(storage)).toEqual(second);
  });
});

describe('normalizeState — validation', () => {
  it('accepts a valid state and normalizes missing optional fields', () => {
    const result = normalizeState({
      columns: [
        {
          id: 'c1',
          title: 'Col',
          cards: [{ id: 'k1', title: 'Card', priority: 'high' }], // no description / dueDate
        },
      ],
    });
    expect(result).toEqual({
      columns: [
        { id: 'c1', title: 'Col', cards: [{ id: 'k1', title: 'Card', description: '', dueDate: '', priority: 'high' }] },
      ],
    });
  });

  it('accepts an empty board (all columns deleted)', () => {
    expect(normalizeState({ columns: [] })).toEqual({ columns: [] });
  });

  it.each([
    ['null', null],
    ['a string', 'hello'],
    ['missing columns', { foo: 1 }],
    ['columns not an array', { columns: 'nope' }],
    ['column without id', { columns: [{ title: 'X', cards: [] }] }],
    ['column without title', { columns: [{ id: 'x', cards: [] }] }],
    ['column cards not an array', { columns: [{ id: 'x', title: 'X', cards: 'nope' }] }],
    ['card without id', { columns: [{ id: 'x', title: 'X', cards: [{ title: 'C', priority: 'low' }] }] }],
    ['card without title', { columns: [{ id: 'x', title: 'X', cards: [{ id: 'c', priority: 'low' }] }] }],
    ['card with invalid priority', { columns: [{ id: 'x', title: 'X', cards: [{ id: 'c', title: 'C', priority: 'urgent' }] }] }],
    ['card that is not an object', { columns: [{ id: 'x', title: 'X', cards: [42] }] }],
  ])('rejects %s', (_label, value) => {
    expect(normalizeState(value)).toBeNull();
  });
});
