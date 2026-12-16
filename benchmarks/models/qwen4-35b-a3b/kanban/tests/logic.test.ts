// ============================================================
// Tests — pure logic: dates, filtering, statistics,
// serialization and default state.
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  cardMatches,
  computeStats,
  createDefaultState,
  dateOffset,
  deserialize,
  isOverdue,
  serialize,
  uid,
  todayISO,
} from '../src/logic';
import type { BoardState, Card, Column } from '../src/types';

function makeCard(overrides: Partial<Card> = {}): Card {
  return {
    id: uid('card'),
    title: 'Card',
    description: '',
    priority: 'Medium',
    dueDate: '',
    ...overrides,
  };
}

function makeColumn(name: string, cards: Card[] = []): Column {
  return { id: uid('col'), name, cards };
}

// ------------------------------------------------------------
describe('uid', () => {
  it('generates unique ids', () => {
    const ids = new Set(Array.from({ length: 100 }, () => uid()));
    expect(ids.size).toBe(100);
  });

  it('uses the given prefix', () => {
    expect(uid('col')).toMatch(/^col-/);
  });
});

// ------------------------------------------------------------
describe('dates', () => {
  it('todayISO returns a YYYY-MM-DD string', () => {
    expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('dateOffset shifts by the requested number of days', () => {
    expect(dateOffset(0)).toBe(todayISO());
    // offset -1 must be strictly before today
    expect(dateOffset(-1) < todayISO()).toBe(true);
    expect(dateOffset(1) > todayISO()).toBe(true);
  });
});

// ------------------------------------------------------------
describe('isOverdue', () => {
  const today = '2025-06-15';

  it('is overdue when strictly in the past', () => {
    expect(isOverdue('2025-06-14', today)).toBe(true);
  });

  it('is NOT overdue when due today', () => {
    expect(isOverdue('2025-06-15', today)).toBe(false);
  });

  it('is NOT overdue when in the future', () => {
    expect(isOverdue('2025-06-16', today)).toBe(false);
  });

  it('is NOT overdue when no due date is set', () => {
    expect(isOverdue('', today)).toBe(false);
  });
});

// ------------------------------------------------------------
describe('cardMatches (search + priority filter)', () => {
  it('matches everything with an empty query and All priority', () => {
    const card = makeCard({ title: 'Anything', priority: 'Low' });
    expect(cardMatches(card, '', 'All')).toBe(true);
  });

  it('filters by title case-insensitively', () => {
    const card = makeCard({ title: 'Fix the LOGIN bug' });
    expect(cardMatches(card, 'login', 'All')).toBe(true);
    expect(cardMatches(card, 'LOGIN', 'All')).toBe(true);
    expect(cardMatches(card, 'signup', 'All')).toBe(false);
  });

  it('filters by priority', () => {
    const card = makeCard({ priority: 'High' });
    expect(cardMatches(card, '', 'High')).toBe(true);
    expect(cardMatches(card, '', 'Low')).toBe(false);
  });

  it('combines query and priority filters', () => {
    const card = makeCard({ title: 'Deploy', priority: 'Medium' });
    expect(cardMatches(card, 'dep', 'Medium')).toBe(true);
    expect(cardMatches(card, 'dep', 'High')).toBe(false);
  });

  it('ignores surrounding whitespace in the query', () => {
    const card = makeCard({ title: 'Deploy' });
    expect(cardMatches(card, '  deploy  ', 'All')).toBe(true);
  });
});

// ------------------------------------------------------------
describe('computeStats', () => {
  const today = '2025-06-15';

  it('counts total, overdue, done and completion rate', () => {
    const columns: Column[] = [
      makeColumn('To Do', [
        makeCard({ dueDate: '2025-06-01' }), // overdue
        makeCard({ dueDate: '2025-07-01' }),
        makeCard({}),
      ]),
      makeColumn('In Progress', [makeCard({ dueDate: '2025-05-31' })]), // overdue
      makeColumn('Done', [makeCard({}), makeCard({ dueDate: '2025-01-01' })]),
    ];
    const stats = computeStats(columns, today);
    expect(stats.total).toBe(6);
    expect(stats.overdue).toBe(3);
    expect(stats.done).toBe(2);
    // 2 / 6 * 100 → 33
    expect(stats.completionRate).toBe(33);
  });

  it('returns zeros on an empty board', () => {
    const stats = computeStats([], today);
    expect(stats).toEqual({ total: 0, overdue: 0, done: 0, completionRate: 0 });
  });

  it('completion rate is 100% when every card is done', () => {
    const columns = [makeColumn('Done', [makeCard(), makeCard()])];
    expect(computeStats(columns, today).completionRate).toBe(100);
  });
});

// ------------------------------------------------------------
describe('serialization', () => {
  it('round-trips the whole board state', () => {
    const state = createDefaultState();
    const restored = deserialize(serialize(state));
    expect(restored).toEqual(state);
  });

  it('returns null for invalid JSON', () => {
    expect(deserialize('not json')).toBeNull();
    expect(deserialize(null)).toBeNull();
  });

  it('returns null for structurally invalid state', () => {
    expect(deserialize(JSON.stringify({ columns: 'nope' }))).toBeNull();
    expect(deserialize(JSON.stringify({ columns: [{ id: 1 }] }))).toBeNull();
    expect(
      deserialize(JSON.stringify({ columns: [{ id: 'c', name: 'x', cards: [{ title: 5 }] }] })),
    ).toBeNull();
  });
});

// ------------------------------------------------------------
describe('createDefaultState', () => {
  it('has the four default columns', () => {
    const state = createDefaultState();
    expect(state.columns.map((c) => c.name)).toEqual([
      'Backlog',
      'To Do',
      'In Progress',
      'Done',
    ]);
  });

  it('spreads example cards across all four columns', () => {
    const state = createDefaultState();
    for (const column of state.columns) {
      expect(column.cards.length).toBeGreaterThan(0);
    }
  });

  it('includes at least one overdue example card', () => {
    const state: BoardState = createDefaultState();
    const all = state.columns.flatMap((c) => c.cards);
    expect(all.some((card) => isOverdue(card.dueDate))).toBe(true);
  });

  it('every card has a title and a valid priority', () => {
    const all = createDefaultState().columns.flatMap((c) => c.cards);
    for (const card of all) {
      expect(card.title).not.toBe('');
      expect(['Low', 'Medium', 'High']).toContain(card.priority);
    }
  });
});