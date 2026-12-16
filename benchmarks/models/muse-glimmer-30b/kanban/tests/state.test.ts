import { describe, it, expect, beforeEach, vi } from 'vitest';
import { KanbanStore } from '../src/state';

// Mock localStorage
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  clear: vi.fn()
};

describe('KanbanStore', () => {
  beforeEach(() => {
    localStorageMock.getItem.mockReturnValue(null);
    localStorageMock.setItem.mockClear();
    
    // Setup global localStorage mock
    if (typeof window !== 'undefined') {
      Object.defineProperty(window, 'localStorage', { 
        value: localStorageMock,
        writable: true 
      });
    } else {
      (global as any).localStorage = localStorageMock;
    }
  });

  it('creates default state with 4 columns', () => {
    const store = new KanbanStore();
    const state = store.getState();
    expect(state.columns).toHaveLength(4);
    expect(state.columns.map(c => c.title)).toEqual(['Backlog', 'To Do', 'In Progress', 'Done']);
  });

  it('adds a new column', () => {
    const store = new KanbanStore();
    store.addColumn('Review');
    const state = store.getState();
    expect(state.columns).toHaveLength(5);
    expect(state.columns[4].title).toBe('Review');
  });

  it('renames a column', () => {
    const store = new KanbanStore();
    const state = store.getState();
    const colId = state.columns[0].id;
    store.renameColumn(colId, 'New Title');
    const newState = store.getState();
    expect(newState.columns[0].title).toBe('New Title');
  });

  it('deletes empty column', () => {
    const store = new KanbanStore();
    // Add an empty column first
    store.addColumn('Empty Column');
    const state = store.getState();
    const colId = state.columns[state.columns.length - 1].id;
    const result = store.deleteColumn(colId);
    expect(result).toBe(true);
    expect(store.getState().columns).toHaveLength(4);
  });

  it('cannot delete non-empty column', () => {
    const store = new KanbanStore();
    const state = store.getState();
    // First column has example cards
    const colId = state.columns[0].id;
    const result = store.deleteColumn(colId);
    expect(result).toBe(false);
  });

  it('adds a card', () => {
    const store = new KanbanStore();
    const state = store.getState();
    const colId = state.columns[0].id;
    store.addCard(colId, { title: 'New Card', priority: 'High', dueDate: '2024-01-01' });
    const newState = store.getState();
    expect(Object.keys(newState.cards)).toHaveLength(Object.keys(state.cards).length + 1);
    expect(newState.columns[0].cardIds).toContain(Object.keys(newState.cards).find(id => newState.cards[id].title === 'New Card'));
  });

  it('deletes a card', () => {
    const store = new KanbanStore();
    const state = store.getState();
    const colId = state.columns[0].id;
    store.addCard(colId, { title: 'To Delete', priority: 'Low' });
    const newState = store.getState();
    const cardId = Object.keys(newState.cards).find(id => newState.cards[id].title === 'To Delete');
    store.deleteCard(cardId!);
    const finalState = store.getState();
    expect(finalState.cards[cardId!]).toBeUndefined();
  });

  it('moves card between columns', () => {
    const store = new KanbanStore();
    const state = store.getState();
    const sourceColId = state.columns[0].id;
    const targetColId = state.columns[1].id;
    
    store.addCard(sourceColId, { title: 'Movable', priority: 'Medium' });
    const withCard = store.getState();
    const cardId = Object.keys(withCard.cards).find(id => withCard.cards[id].title === 'Movable');
    
    store.moveCard(cardId!, targetColId);
    const movedState = store.getState();
    expect(movedState.cards[cardId!].columnId).toBe(targetColId);
    expect(movedState.columns[0].cardIds).not.toContain(cardId);
    expect(movedState.columns[1].cardIds).toContain(cardId);
  });

  it('saves to localStorage', () => {
    const store = new KanbanStore();
    expect(localStorageMock.setItem).toHaveBeenCalled();
  });
});
