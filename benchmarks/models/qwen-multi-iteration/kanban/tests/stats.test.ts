import { describe, expect, it } from 'vitest';
import { computeStats } from '../src/stats';
import type { BoardState, Card } from '../src/types';
import { DONE_COLUMN_ID } from '../src/types';

const NOW = new Date(2024, 5, 15); // 2024-06-15

function card(title: string, dueDate = ''): Card {
  return { id: title, title, description: '', priority: 'medium', dueDate };
}

function stateWith(doneCount: number, extra: Card[] = []): BoardState {
  return {
    columns: [
      { id: 'todo', title: 'To Do', cards: [card('Task A'), ...extra] }, // no due date
      { id: DONE_COLUMN_ID, title: 'Done', cards: Array.from({ length: doneCount }, (_, i) => card(`done-${i}`)) },
    ],
  };
}

describe('computeStats', () => {
  it('counts total cards across all columns', () => {
    expect(computeStats(stateWith(2), NOW).total).toBe(3); // 1 todo + 2 done
  });

  it('counts overdue cards (due date strictly before today)', () => {
    const s = stateWith(0, [card('Late', '2024-06-14'), card('Today', '2024-06-15'), card('Soon', '2024-06-20'), card('No date')]);
    expect(computeStats(s, NOW).overdue).toBe(1);
  });

  it('counts done cards from the Done column only', () => {
    expect(computeStats(stateWith(3), NOW).done).toBe(3);
  });

  it('computes the completion rate as Done/Total × 100, rounded', () => {
    // 1 done / 3 total = 33.33% → 33 (Task A + x + 1 done)
    expect(computeStats(stateWith(1, [card('x')]), NOW).completionRate).toBe(33);
    // 2 done / 3 total = 66.66% → 67 (Task A + 2 done)
    expect(computeStats(stateWith(2), NOW).completionRate).toBe(67);
    // every card done = 100
    const full: BoardState = {
      columns: [
        { id: 'todo', title: 'To Do', cards: [] },
        { id: DONE_COLUMN_ID, title: 'Done', cards: [card('a'), card('b')] },
      ],
    };
    expect(computeStats(full, NOW).completionRate).toBe(100);
  });

  it('returns 0% (not NaN) when the board is empty', () => {
    const empty: BoardState = { columns: [] };
    expect(computeStats(empty, NOW)).toEqual({ total: 0, overdue: 0, done: 0, completionRate: 0 });
  });

  it('treats a renamed "Done" column as the done column', () => {
    const s: BoardState = {
      columns: [
        { id: 'x', title: 'Done', cards: [card('a'), card('b')] },
        { id: 'y', title: 'Other', cards: [card('c')] },
      ],
    };
    const stats = computeStats(s, NOW);
    expect(stats.done).toBe(2);
    expect(stats.completionRate).toBe(67);
  });
});
