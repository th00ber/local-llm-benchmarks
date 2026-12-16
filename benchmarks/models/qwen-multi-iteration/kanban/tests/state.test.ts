import { describe, expect, it } from 'vitest';
import {
  addCard,
  addColumn,
  createCard,
  createColumn,
  createInitialState,
  deleteCard,
  deleteColumn,
  isDoneColumn,
  moveCard,
  moveCardBefore,
  renameColumn,
} from '../src/state';
import type { BoardState, Card } from '../src/types';
import { DONE_COLUMN_ID } from '../src/types';

/** Deterministic test state: column A [a1, a2], column B [b1]. */
function makeState(): BoardState {
  const card = (id: string): Card => ({ id, title: id, description: '', priority: 'medium', dueDate: '' });
  return {
    columns: [
      { id: 'a', title: 'A', cards: [card('a1'), card('a2')] },
      { id: 'b', title: 'B', cards: [card('b1')] },
    ],
  };
}

const titles = (s: BoardState) => s.columns.map((c) => c.title);
const idsIn = (s: BoardState, colId: string) => s.columns.find((c) => c.id === colId)!.cards.map((c) => c.id);

// ------------------------------------------------------------
describe('createInitialState', () => {
  it('creates the four default columns in order', () => {
    const s = createInitialState();
    expect(titles(s)).toEqual(['Backlog', 'To Do', 'In Progress', 'Done']);
    expect(s.columns[3].id).toBe(DONE_COLUMN_ID);
  });

  it('spreads example cards across all four columns', () => {
    const s = createInitialState();
    for (const col of s.columns) expect(col.cards.length).toBeGreaterThan(0);
  });
});

describe('isDoneColumn', () => {
  it('matches by the done column id', () => {
    expect(isDoneColumn(createColumn('Whatever', [], DONE_COLUMN_ID))).toBe(true);
  });

  it('matches by the title "Done" (case-insensitive)', () => {
    expect(isDoneColumn(createColumn('done'))).toBe(true);
    expect(isDoneColumn(createColumn('DONE '))).toBe(true);
    expect(isDoneColumn(createColumn('Doing'))).toBe(false);
  });
});

// ------------------------------------------------------------
describe('addColumn', () => {
  it('appends a new column with a trimmed title and a unique id', () => {
    const s = makeState();
    const next = addColumn(s, '  Review  ');
    expect(next).not.toBe(s);
    expect(titles(next)).toEqual(['A', 'B', 'Review']);
    expect(next.columns[2].id).not.toBe('a');
    expect(next.columns[2].id).not.toBe('b');
    // original state untouched (immutability)
    expect(titles(s)).toEqual(['A', 'B']);
  });

  it('is a no-op for blank titles', () => {
    const s = makeState();
    expect(addColumn(s, '   ')).toBe(s);
  });
});

describe('renameColumn', () => {
  it('renames the target column only', () => {
    const next = renameColumn(makeState(), 'a', 'Alpha');
    expect(titles(next)).toEqual(['Alpha', 'B']);
  });

  it('is a no-op for unknown ids or blank titles', () => {
    const s = makeState();
    expect(renameColumn(s, 'nope', 'X')).toBe(s);
    expect(renameColumn(s, 'a', '  ')).toBe(s);
  });
});

describe('deleteColumn', () => {
  it('deletes an empty column', () => {
    const s = makeState();
    const emptied = deleteCard(s, 'b1'); // b is now empty
    expect(emptied.columns[1].cards).toHaveLength(0);
    const next = deleteColumn(emptied, 'b');
    expect(titles(next)).toEqual(['A']);
  });

  it('refuses to delete a non-empty column (same state returned)', () => {
    const s = makeState();
    expect(deleteColumn(s, 'a')).toBe(s);
  });

  it('is a no-op for unknown ids', () => {
    const s = makeState();
    expect(deleteColumn(s, 'nope')).toBe(s);
  });
});

// ------------------------------------------------------------
describe('addCard', () => {
  it('appends a card at the end of the target column with defaults', () => {
    const next = addCard(makeState(), 'a', { title: 'New' });
    expect(idsIn(next, 'a')).toHaveLength(3);
    expect(idsIn(next, 'a')[2]).not.toMatch(/^a[12]$/);
    const added = next.columns[0].cards[2];
    expect(added.title).toBe('New');
    expect(added.priority).toBe('medium');
    expect(added.description).toBe('');
    expect(added.dueDate).toBe('');
  });

  it('keeps the provided priority, due date and description (trimmed)', () => {
    const next = addCard(makeState(), 'b', {
      title: '  T  ',
      priority: 'high',
      dueDate: '2030-01-01',
      description: '  hello  ',
    });
    const added = next.columns[1].cards[1];
    expect(added.title).toBe('T');
    expect(added.priority).toBe('high');
    expect(added.dueDate).toBe('2030-01-01');
    expect(added.description).toBe('hello');
  });

  it('is a no-op for blank titles or unknown columns', () => {
    const s = makeState();
    expect(addCard(s, 'a', { title: '   ' })).toBe(s);
    expect(addCard(s, 'nope', { title: 'X' })).toBe(s);
  });
});

describe('deleteCard', () => {
  it('removes the card from whichever column holds it', () => {
    const next = deleteCard(makeState(), 'a2');
    expect(idsIn(next, 'a')).toEqual(['a1']);
    expect(idsIn(next, 'b')).toEqual(['b1']);
  });

  it('is a no-op for unknown card ids', () => {
    const s = makeState();
    expect(deleteCard(s, 'nope')).toBe(s);
  });
});

// ------------------------------------------------------------
describe('moveCard', () => {
  it('moves a card to the end of another column', () => {
    const next = moveCard(makeState(), 'a1', 'b', 99); // clamped to end
    expect(idsIn(next, 'a')).toEqual(['a2']);
    expect(idsIn(next, 'b')).toEqual(['b1', 'a1']);
  });

  it('moves a card to a specific index in another column', () => {
    const s = makeState();
    const bigger = addCard(s, 'b', { title: 'b2' }); // b = [b1, b2]
    const b2Id = bigger.columns[1].cards[1].id;
    const next = moveCard(bigger, 'a1', 'b', 1);
    expect(idsIn(next, 'b')).toEqual(['b1', 'a1', b2Id]);
  });

  it('reorders within the same column (moving down)', () => {
    const next = moveCard(makeState(), 'a1', 'a', 2); // a1 after a2
    expect(idsIn(next, 'a')).toEqual(['a2', 'a1']);
  });

  it('reorders within the same column (moving up)', () => {
    const next = moveCard(makeState(), 'a2', 'a', 0);
    expect(idsIn(next, 'a')).toEqual(['a2', 'a1']);
  });

  it('clamps out-of-range indices to valid bounds', () => {
    const down = moveCard(makeState(), 'a1', 'a', 99);
    expect(idsIn(down, 'a')).toEqual(['a2', 'a1']);
    const up = moveCard(makeState(), 'a2', 'a', -5);
    expect(idsIn(up, 'a')).toEqual(['a2', 'a1']);
  });

  it('is a no-op for unknown card or column ids', () => {
    const s = makeState();
    expect(moveCard(s, 'nope', 'a', 0)).toBe(s);
    expect(moveCard(s, 'a1', 'nope', 0)).toBe(s);
  });
});

describe('moveCardBefore', () => {
  it('inserts before the given neighbour in another column', () => {
    const s = makeState();
    const bigger = addCard(s, 'b', { title: 'b2' }); // b = [b1, b2]
    const b2Id = bigger.columns[1].cards[1].id;
    const next = moveCardBefore(bigger, 'a1', 'b', b2Id);
    expect(idsIn(next, 'b')).toEqual(['b1', 'a1', b2Id]);
  });

  it('appends at the end when beforeCardId is null', () => {
    const next = moveCardBefore(makeState(), 'a1', 'b', null);
    expect(idsIn(next, 'b')).toEqual(['b1', 'a1']);
  });

  it('reorders within the same column relative to a neighbour', () => {
    const next = moveCardBefore(makeState(), 'a2', 'a', 'a1'); // a2 before a1
    expect(idsIn(next, 'a')).toEqual(['a2', 'a1']);
  });

  it('keeps the order when the neighbour is already after the card', () => {
    const s = makeState(); // a = [a1, a2]: a1 is already before a2
    const next = moveCardBefore(s, 'a1', 'a', 'a2');
    expect(idsIn(next, 'a')).toEqual(['a1', 'a2']);
  });

  it('is a no-op when the neighbour does not exist', () => {
    const s = makeState();
    expect(moveCardBefore(s, 'a1', 'b', 'ghost')).toBe(s);
  });

  it('is a no-op when dropping a card onto itself', () => {
    const s = makeState();
    expect(moveCardBefore(s, 'a1', 'a', 'a1')).toBe(s);
  });
});

describe('createCard', () => {
  it('normalizes optional fields and trims the title', () => {
    const card = createCard({ title: '  X ' });
    expect(card.title).toBe('X');
    expect(card.priority).toBe('medium');
    expect(card.description).toBe('');
    expect(card.dueDate).toBe('');
    expect(card.id).toBeTruthy();
  });
});
