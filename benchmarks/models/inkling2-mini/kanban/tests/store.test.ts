// ============================================================
// Store — unit tests for the pure board logic
// ============================================================

import { describe, it, expect } from 'vitest';
import type { BoardState } from '../src/types';
import {
  seedBoard,
  addColumn,
  renameColumn,
  deleteColumn,
  addCard,
  deleteCard,
  moveCard,
  visibleCardIds,
  computeStats,
  cardsInColumn,
  isOverdue,
  todayISO,
  uid,
} from '../src/store';

// --- seed ──────────────────────────────────────────────────────

describe('seedBoard', () => {
  it('creates the four default columns', () => {
    const state = seedBoard();
    expect(state.columns.map((c) => c.title)).toEqual(['Backlog', 'To Do', 'In Progress', 'Done']);
  });

  it('creates example cards spread across every column', () => {
    const state = seedBoard();
    for (const col of state.columns) {
      expect(cardsInColumn(state, col.id).length).toBeGreaterThan(0);
    }
  });

  it('marks the Done column as doneColumnId', () => {
    const state = seedBoard();
    expect(state.doneColumnId).toBe(state.columns.find((c) => c.title === 'Done')!.id);
  });
});

// --- columns ───────────────────────────────────────────────────

describe('columns', () => {
  it('adds a column with a trimmed title', () => {
    const state = seedBoard();
    const next = addColumn(state, '  Sprint 9  ');
    expect(next.columns.length).toBe(5);
    expect(next.columns[4].title).toBe('Sprint 9');
  });

  it('refuses an empty column title', () => {
    const state = seedBoard();
    expect(addColumn(state, '   ')).toBe(state);
  });

  it('renames a column', () => {
    const state = seedBoard();
    const col = state.columns[0];
    const next = renameColumn(state, col.id, 'Research');
    expect(next.columns.find((c) => c.id === col.id)!.title).toBe('Research');
  });

  it('refuses to delete a non-empty column', () => {
    const state = seedBoard();
    const target = state.columns.find((c) => cardsInColumn(state, c.id).length > 0)!;
    expect(deleteColumn(state, target.id)).toBe(state);
  });

  it('deletes an empty column and clears doneColumnId if it was the Done column', () => {
    const state = seedBoard();
    const doneId = state.doneColumnId!;
    // empty the Done column by removing its cards
    const emptyState: BoardState = {
      ...state,
      cards: state.cards.filter((c) => c.columnId !== doneId),
    };
    const next = deleteColumn(emptyState, doneId);
    expect(next.columns.some((c) => c.id === doneId)).toBe(false);
    expect(next.doneColumnId).toBe(null);
  });
});

// --- cards ──────────────────────────────────────────────────────

describe('cards', () => {
  it('adds a card to a column', () => {
    const state = seedBoard();
    const colId = state.columns[0].id;
    const next = addCard(state, colId, { title: 'New task', description: 'Details', priority: 'High', dueDate: '2030-01-15' });
    const newCard = cardsInColumn(next, colId).at(-1)!;
    expect(newCard.title).toBe('New task');
    expect(newCard.description).toBe('Details');
    expect(newCard.priority).toBe('High');
    expect(newCard.dueDate).toBe('2030-01-15');
  });

  it('refuses to add a card with an empty title', () => {
    const state = seedBoard();
    expect(addCard(state, state.columns[0].id, { title: '   ' })).toBe(state);
  });

  it('deletes a card', () => {
    const state = seedBoard();
    const target = state.cards[0];
    const next = deleteCard(state, target.id);
    expect(next.cards.some((c) => c.id === target.id)).toBe(false);
    expect(next.cards.length).toBe(state.cards.length - 1);
  });
});

// --- moveCard ──────────────────────────────────────────────────

describe('moveCard', () => {
  it('reorders cards within a column', () => {
    const state = seedBoard();
    const [backlog] = state.columns;
    const col = cardsInColumn(state, backlog.id);
    expect(col.length).toBeGreaterThanOrEqual(2);
    const [first] = col;
    const next = moveCard(state, first.id, backlog.id, 1);
    const after = cardsInColumn(next, backlog.id);
    expect(after[0].id).not.toBe(first.id);
    expect(after[1].id).toBe(first.id);
  });

  it('moves a card to a different column', () => {
    const state = seedBoard();
    const card = state.cards.find((c) => c.columnId === state.columns[0].id)!;
    const targetCol = state.columns[2].id;
    const next = moveCard(state, card.id, targetCol, 0);
    expect(cardsInColumn(next, targetCol).some((c) => c.id === card.id)).toBe(true);
    expect(cardsInColumn(next, state.columns[0].id).some((c) => c.id === card.id)).toBe(false);
  });

  it('clamps the insertion index when out of range', () => {
    const state = seedBoard();
    const colId = state.columns[0].id;
    const card = cardsInColumn(state, colId)[0];
    const next = moveCard(state, card.id, colId, 99);
    const after = cardsInColumn(next, colId);
    expect(after[after.length - 1].id).toBe(card.id);
  });

  it('refuses to move into a non-existent column', () => {
    const state = seedBoard();
    const card = state.cards[0];
    expect(moveCard(state, card.id, 'no-such-col', 0)).toBe(state);
  });
});

// --- filtering ─────────────────────────────────────────────────

describe('visibleCardIds', () => {
  it('filters by title, case-insensitive', () => {
    const state = seedBoard();
    const ids = visibleCardIds(state, { search: 'drag', priority: 'All' });
    expect(ids.size).toBe(1);
    expect([...ids][0]).toBe(state.cards.find((c) => c.title.toLowerCase().includes('drag'))!.id);
  });

  it('filters by priority', () => {
    const state = seedBoard();
    const ids = visibleCardIds(state, { search: '', priority: 'High' });
    for (const id of ids) {
      expect(state.cards.find((c) => c.id === id)!.priority).toBe('High');
    }
    expect(ids.size).toBe(state.cards.filter((c) => c.priority === 'High').length);
  });

  it('returns only cards matching both filters', () => {
    const state = seedBoard();
    const ids = visibleCardIds(state, { search: 'drag', priority: 'Low' });
    expect(ids.size).toBe(0); // no Low-priority card mentions drag
  });
});

// --- stats ───────────────────────────────────────────────────

describe('computeStats', () => {
  it('computes total / overdue / done / completion rate', () => {
    const state = seedBoard();
    const stats = computeStats(state);
    expect(stats.total).toBe(state.cards.length);
    expect(stats.overdue).toBe(state.cards.filter((c) => isOverdue(c)).length);
    const done = state.cards.filter((c) => c.columnId === state.doneColumnId).length;
    expect(stats.done).toBe(done);
    expect(stats.completionRate).toBe(Math.round((done / stats.total) * 100));
  });

  it('treats a card with today as not overdue', () => {
    const state = seedBoard();
    const card = { ...state.cards[0], dueDate: todayISO() };
    expect(isOverdue(card)).toBe(false);
  });

  it('treats past due dates as overdue', () => {
    const state = seedBoard();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const card = { ...state.cards[0], dueDate: todayISO(yesterday) };
    expect(isOverdue(card)).toBe(true);
  });
});

// --- helpers ───────────────────────────────────────────────────

describe('helpers', () => {
  it('uid produces unique-ish ids', () => {
    const ids = new Set(Array.from({ length: 50 }, () => uid()));
    expect(ids.size).toBe(50);
  });
});
