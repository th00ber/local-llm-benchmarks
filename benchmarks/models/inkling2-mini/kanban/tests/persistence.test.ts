// ============================================================
// Persistence — localStorage roundtrip tests (jsdom)
// ============================================================

import { describe, it, expect, beforeEach } from 'vitest';
import { seedBoard, addCard } from '../src/store';
import type { BoardState } from '../src/types';
import { saveState, loadState, STATE_KEY, saveTheme, loadTheme, THEME_KEY } from '../src/persistence';

beforeEach(() => {
  localStorage.clear();
});

describe('persistence', () => {
  it('saves and loads a board state', () => {
    const state = seedBoard();
    saveState(state);
    const loaded = loadState();
    expect(loaded).not.toBeNull();
    expect(loaded!.columns.map((c) => c.id)).toEqual(state.columns.map((c) => c.id));
    expect(loaded!.cards.length).toBe(state.cards.length);
    expect(loaded!.doneColumnId).toBe(state.doneColumnId);
  });

  it('returns null when nothing is saved', () => {
    expect(loadState()).toBeNull();
  });

  it('returns null for corrupted JSON', () => {
    localStorage.setItem(STATE_KEY, '{not-json');
    expect(loadState()).toBeNull();
  });

  it('returns null for structurally invalid state', () => {
    localStorage.setItem(STATE_KEY, JSON.stringify({ columns: [], cards: [] }));
    expect(loadState()).toBeNull();
  });

  it('drops cards referencing missing columns', () => {
    const state: BoardState = {
      columns: [{ id: 'col-ok', title: 'Ok' }],
      cards: [
        { id: 'c1', columnId: 'col-ok', title: 'Keep', description: '', priority: 'Low', dueDate: null, createdAt: 1 },
        { id: 'c2', columnId: 'col-missing', title: 'Drop', description: '', priority: 'High', dueDate: null, createdAt: 2 },
      ],
      doneColumnId: 'col-ok',
    };
    saveState(state);
    const loaded = loadState()!;
    expect(loaded.cards.map((c) => c.id)).toEqual(['c1']);
  });

  it('sanitizes invalid priorities and malformed dates', () => {
    const state: BoardState = {
      columns: [{ id: 'col-a', title: 'A' }],
      cards: [
        { id: 'c1', columnId: 'col-a', title: 'T', description: '', priority: 'Ultra' as never, dueDate: 'not-a-date', createdAt: 1 },
      ],
      doneColumnId: null,
    };
    saveState(state);
    const loaded = loadState()!;
    expect(loaded.cards[0].priority).toBe('Medium');
    expect(loaded.cards[0].dueDate).toBeNull();
  });

  it('persists the theme', () => {
    saveTheme('light');
    expect(loadTheme()).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });

  it('returns null for an unknown theme', () => {
    localStorage.setItem(THEME_KEY, 'neon');
    expect(loadTheme()).toBeNull();
  });

  it('survives a realistic multi-step session', () => {
    let state = seedBoard();
    state = addCard(state, state.columns[0].id, { title: 'Session task', priority: 'High', dueDate: '2030-05-01' });
    saveState(state);
    const loaded = loadState()!;
    expect(loaded.cards.some((c) => c.title === 'Session task' && c.priority === 'High')).toBe(true);
  });
});
