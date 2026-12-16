import { describe, expect, it } from 'vitest';
import {
  addCard,
  addColumn,
  computeStats,
  createDefaultBoard,
  createExampleBoard,
  deleteCard,
  deleteColumn,
  findCard,
  filterCards,
  isDoneColumn,
  isOverdue,
  isValidPriority,
  moveCard,
  renameColumn,
  todayISO,
  updateCard,
  validateState,
} from '../src/board';
import type { BoardState, Card, Column } from '../src/types';

// Helpers ———————————————————————————————————————————————————————————

function makeColumn(id: string, title: string, cards: Array<Partial<Card> & { title: string }>): Column {
  return {
    id,
    title,
    cards: cards.map((c, i) => ({
      id: `${id}-card-${i}`,
      title: c.title,
      description: c.description ?? '',
      priority: c.priority ?? 'Medium',
      dueDate: c.dueDate ?? null,
    })),
  };
}

function makeState(...columns: Column[]): BoardState {
  return { columns };
}

const NOW = new Date('2025-06-15T10:00:00');

// —————————————————————————————————————————————————————————————————

describe('createDefaultBoard / createExampleBoard', () => {
  it('creates four empty default columns', () => {
    const state = createDefaultBoard();
    expect(state.columns.map((c) => c.title)).toEqual(['Backlog', 'To Do', 'In Progress', 'Done']);
    expect(state.columns.every((c) => c.cards.length === 0)).toBe(true);
    expect(state.columns.every((c) => !!c.id)).toBe(true);
  });

  it('creates example cards spread across the four default columns', () => {
    const state = createExampleBoard(NOW);
    expect(state.columns).toHaveLength(4);
    const total = state.columns.reduce((n, c) => n + c.cards.length, 0);
    expect(total).toBeGreaterThanOrEqual(6);
    // every example column should hold at least one card
    for (const col of state.columns) expect(col.cards.length).toBeGreaterThan(0);
    // examples include at least one past-due card (relative to `NOW`)
    const today = todayISO(NOW);
    const anyOverdue = state.columns.some((c) => c.cards.some((card) => isOverdue(card, today)));
    expect(anyOverdue).toBe(true);
  });
});

describe('validateState', () => {
  it('round-trips a valid state', () => {
    const state = createExampleBoard(NOW);
    const validated = validateState(JSON.parse(JSON.stringify(state)));
    expect(validated).not.toBeNull();
    expect(validated!.columns.length).toBe(4);
    expect(validated!.columns[3].cards.length).toBe(state.columns[3].cards.length);
  });

  it('rejects malformed payloads', () => {
    expect(validateState(null)).toBeNull();
    expect(validateState({ columns: 'nope' })).toBeNull();
    expect(validateState({ columns: [{ id: 1, title: 'x', cards: [] }] })).toBeNull();
    expect(validateState({ columns: [{ id: 'ok', title: 'ok', cards: [{ id: 1 }] }] })).toBeNull();
  });

  it('normalises invalid priorities and due dates', () => {
    const validated = validateState({
      columns: [
        {
          id: 'c1',
          title: 'Column',
          cards: [{ id: 'x', title: 't', priority: 'urgent', dueDate: 'yesterday', description: '' }],
        },
      ],
    });
    expect(validated).not.toBeNull();
    expect(validated!.columns[0].cards[0].priority).toBe('Medium');
    expect(validated!.columns[0].cards[0].dueDate).toBeNull();
  });
});

describe('isOverdue / isValidPriority', () => {
  it('is overdue only when due date is before today', () => {
    const card = (date: string | null): Card => ({ id: 'c', title: 't', description: '', priority: 'Low', dueDate: date });
    expect(isOverdue(card('2025-06-01'), '2025-06-15')).toBe(true);
    expect(isOverdue(card('2025-06-15'), '2025-06-15')).toBe(false);
    expect(isOverdue(card('2025-06-20'), '2025-06-15')).toBe(false);
    expect(isOverdue(card(null), '2025-06-15')).toBe(false);
  });

  it('validates priorities', () => {
    expect(isValidPriority('Low')).toBe(true);
    expect(isValidPriority('Medium')).toBe(true);
    expect(isValidPriority('High')).toBe(true);
    expect(isValidPriority('Urgent')).toBe(false);
    expect(isValidPriority(42)).toBe(false);
  });
});

describe('filterCards', () => {
  const cards: Card[] = [
    { id: '1', title: 'Design landing page', description: '', priority: 'High', dueDate: null },
    { id: '2', title: 'Write tests', description: '', priority: 'Medium', dueDate: null },
    { id: '3', title: 'Deploy production', description: '', priority: 'Low', dueDate: null },
  ];

  it('filters by search query, case-insensitive substring', () => {
    expect(filterCards(cards, 'design', 'All').map((c) => c.id)).toEqual(['1']);
    expect(filterCards(cards, 'DEPLOY', 'All').map((c) => c.id)).toEqual(['3']);
    expect(filterCards(cards, '  ', 'All').map((c) => c.id)).toEqual(['1', '2', '3']);
  });

  it('filters by priority', () => {
    expect(filterCards(cards, '', 'Low').map((c) => c.id)).toEqual(['3']);
    expect(filterCards(cards, '', 'High').map((c) => c.id)).toEqual(['1']);
  });

  it('combines search and priority', () => {
    expect(filterCards(cards, 'page', 'Medium')).toEqual([]);
    expect(filterCards(cards, 'tests', 'Medium').map((c) => c.id)).toEqual(['2']);
  });

  it('does not leave hidden-card placeholders', () => {
    const result = filterCards(cards, 'tests', 'High');
    expect(result).toEqual([]);
  });
});

describe('computeStats', () => {
  it('computes totals, overdue and completion', () => {
    const state = makeState(
      makeColumn('c1', 'To Do', [
        { title: 'a', priority: 'High', dueDate: '2025-06-10' }, // overdue
        { title: 'b', priority: 'Low', dueDate: '2025-06-20' },
      ]),
      makeColumn('c2', 'Done', [
        { title: 'c', priority: 'Medium', dueDate: '2025-06-01' }, // overdue
        { title: 'd', priority: 'Low', dueDate: null },
      ]),
    );
    const stats = computeStats(state, '2025-06-15');
    expect(stats.total).toBe(4);
    expect(stats.overdue).toBe(2);
    expect(stats.done).toBe(2);
    expect(stats.completionRate).toBe(50);
  });

  it('returns 0% completion when there are no cards', () => {
    expect(computeStats(makeState(makeColumn('c', 'Done', [])), '2025-06-15').completionRate).toBe(0);
  });

  it('detects done columns case-insensitively', () => {
    expect(isDoneColumn({ id: 'x', title: 'done', cards: [] })).toBe(true);
    expect(isDoneColumn({ id: 'x', title: ' DONE ', cards: [] })).toBe(true);
    expect(isDoneColumn({ id: 'x', title: 'To Do', cards: [] })).toBe(false);
  });
});

describe('column mutations', () => {
  it('adds a trimmed column and ignores empty names', () => {
    const base = makeState(makeColumn('c1', 'Backlog', []));
    const withCol = addColumn(base, '  Ideas  ');
    expect(withCol.columns).toHaveLength(2);
    expect(withCol.columns[1].title).toBe('Ideas');
    expect(addColumn(base, '   ').columns).toHaveLength(1);
  });

  it('renames a column and ignores empty names', () => {
    const base = makeState(makeColumn('c1', 'Backlog', []));
    const renamed = renameColumn(base, 'c1', '  Roadmap ');
    expect(renamed.columns[0].title).toBe('Roadmap');
    expect(renameColumn(base, 'c1', '  ').columns[0].title).toBe('Backlog');
  });

  it('deletes only empty columns', () => {
    const withCards = makeState(makeColumn('c1', 'To Do', [{ title: 'x' }]), makeColumn('c2', 'Done', []));
    expect(deleteColumn(withCards, 'c1')).toBeNull();
    const emptyDeleted = deleteColumn(withCards, 'c2')!;
    expect(emptyDeleted.columns.map((c) => c.id)).toEqual(['c1']);
  });
});

describe('card mutations', () => {
  it('adds a card with a trimmed title and generated id', () => {
    const base = makeState(makeColumn('c1', 'To Do', []));
    const next = addCard(base, 'c1', { title: '  Hello  ', description: '', priority: 'High', dueDate: null });
    expect(next.columns[0].cards).toHaveLength(1);
    expect(next.columns[0].cards[0].title).toBe('Hello');
    expect(next.columns[0].cards[0].id).toBeTruthy();
    // the input state must not be mutated
    expect(base.columns[0].cards).toHaveLength(0);
  });

  it('updates a card', () => {
    const base = makeState(makeColumn('c1', 'To Do', [{ title: 'old' }]));
    const next = updateCard(base, 'c1-card-0', { title: 'new', priority: 'High' });
    expect(next.columns[0].cards[0].title).toBe('new');
    expect(next.columns[0].cards[0].priority).toBe('High');
  });

  it('deletes a card from any column', () => {
    const base = makeState(makeColumn('c1', 'To Do', [{ title: 'a' }, { title: 'b' }]));
    const next = deleteCard(base, 'c1-card-0');
    expect(next.columns[0].cards.map((c) => c.title)).toEqual(['b']);
  });
});

describe('moveCard', () => {
  it('moves across columns', () => {
    const base = makeState(
      makeColumn('c1', 'To Do', [{ title: 'a' }, { title: 'b' }]),
      makeColumn('c2', 'Done', [{ title: 'c' }]),
    );
    const next = moveCard(base, 'c1-card-0', 'c2', 1)!;
    expect(next.columns[0].cards.map((c) => c.title)).toEqual(['b']);
    expect(next.columns[1].cards.map((c) => c.title)).toEqual(['c', 'a']);
  });

  it('reorders within the same column (forward)', () => {
    const base = makeState(
      makeColumn('c1', 'To Do', [{ title: 'a' }, { title: 'b' }, { title: 'c' }]),
    );
    const next = moveCard(base, 'c1-card-0', 'c1', 2)!; // move "a" before "c"
    expect(next.columns[0].cards.map((c) => c.title)).toEqual(['b', 'a', 'c']);
  });

  it('reorders within the same column (backward)', () => {
    const base = makeState(
      makeColumn('c1', 'To Do', [{ title: 'a' }, { title: 'b' }, { title: 'c' }]),
    );
    const next = moveCard(base, 'c1-card-2', 'c1', 0)!; // move "c" to the top
    expect(next.columns[0].cards.map((c) => c.title)).toEqual(['c', 'a', 'b']);
  });

  it('clamps the insertion index', () => {
    const base = makeState(makeColumn('c1', 'To Do', [{ title: 'a' }]));
    const next = moveCard(base, 'c1-card-0', 'c1', 99)!;
    expect(next.columns[0].cards).toHaveLength(1);
  });

  it('returns null for unknown cards or columns', () => {
    const base = makeState(makeColumn('c1', 'To Do', [{ title: 'a' }]));
    expect(moveCard(base, 'nope', 'c1', 0)).toBeNull();
    expect(moveCard(base, 'c1-card-0', 'nope', 0)).toBeNull();
  });

  it('finds a card across columns', () => {
    const base = makeState(
      makeColumn('c1', 'To Do', [{ title: 'a' }]),
      makeColumn('c2', 'Done', [{ title: 'b' }]),
    );
    expect(findCard(base, 'c2-card-0')).toEqual({ columnId: 'c2', index: 0 });
    expect(findCard(base, 'nope')).toBeNull();
  });
});
