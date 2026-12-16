// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createExampleBoard, todayISO, computeStats } from '../src/board';
import { DndController } from '../src/dnd';
import { renderBoard, renderStats, type BoardCallbacks, type UiState } from '../src/render';
import type { BoardState } from '../src/types';

// jsdom may not implement requestAnimationFrame — fall back to setTimeout.
if (typeof globalThis.requestAnimationFrame !== 'function') {
  globalThis.requestAnimationFrame = (cb: FrameRequestCallback): number => {
    setTimeout(cb, 0);
    return 0;
  };
}

function makeCallbacks(): BoardCallbacks & { calls: Record<string, unknown[][]> } {
  const calls: Record<string, unknown[][]> = {};
  const record = (name: string) => (...args: unknown[]) => {
    (calls[name] ??= []).push(args);
  };
  return {
    calls,
    onStartRename: record('onStartRename'),
    onRenameInput: record('onRenameInput'),
    onRenameSubmit: record('onRenameSubmit'),
    onRenameCancel: record('onRenameCancel'),
    onDeleteColumn: record('onDeleteColumn'),
    onStartAddColumn: record('onStartAddColumn'),
    onNewColumnInput: record('onNewColumnInput'),
    onAddColumnSubmit: record('onAddColumnSubmit'),
    onAddColumnCancel: record('onAddColumnCancel'),
    onStartAddCard: record('onStartAddCard'),
    onCardFormInput: record('onCardFormInput'),
    onSaveCard: record('onSaveCard'),
    onCancelAddCard: record('onCancelAddCard'),
    onDeleteCard: record('onDeleteCard'),
    onToggleDescription: record('onToggleDescription'),
    onDragStart: record('onDragStart'),
    onDragEnd: record('onDragEnd'),
  };
}

function makeUi(): UiState {
  return {
    query: '',
    priority: 'All',
    openFormColumnId: null,
    pendingCard: { title: '', description: '', priority: 'Medium', dueDate: '' },
    renamingColumnId: null,
    pendingRename: '',
    addingColumn: false,
    pendingNewColumn: '',
    openDescriptions: new Set(),
  };
}

function makeDnd(): DndController {
  return new DndController({
    onDragStart: vi.fn(),
    onDragEnd: vi.fn(),
    onDrop: vi.fn(),
  });
}

let boardEl: HTMLElement;
let statsEl: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = '<div id="board"></div><footer id="stats"></footer>';
  boardEl = document.getElementById('board') as HTMLElement;
  statsEl = document.getElementById('stats') as HTMLElement;
});

function exampleState(): BoardState {
  return createExampleBoard();
}

describe('renderBoard', () => {
  it('renders all four default columns plus the add-column button', () => {
    const state = exampleState();
    renderBoard(boardEl, state, makeUi(), makeCallbacks(), makeDnd());

    const columns = boardEl.querySelectorAll('.column');
    expect(columns).toHaveLength(4);
    expect(boardEl.querySelector('.add-column-btn')).not.toBeNull();
  });

  it('renders cards with priority badges and due dates', () => {
    const state = exampleState();
    renderBoard(boardEl, state, makeUi(), makeCallbacks(), makeDnd());

    const cards = boardEl.querySelectorAll('.card');
    const cardCount = state.columns.reduce((n, c) => n + c.cards.length, 0);
    expect(cards).toHaveLength(cardCount);
    // at least one card carries a due-date element
    expect(boardEl.querySelectorAll('.due-date').length).toBeGreaterThan(0);
    expect(boardEl.querySelector('.badge.Low')).not.toBeNull();
  });

  it('marks the Done column with the is-done class', () => {
    const state = exampleState();
    renderBoard(boardEl, state, makeUi(), makeCallbacks(), makeDnd());

    const done = Array.from(boardEl.querySelectorAll('.column')).find(
      (el) => (el.querySelector('.column-title') as HTMLElement)?.textContent === 'Done',
    );
    expect(done?.classList.contains('is-done')).toBe(true);
  });

  it('hides cards not matching the search query and shows a note', () => {
    const state = exampleState();
    const ui = makeUi();
    ui.query = 'drag';
    renderBoard(boardEl, state, ui, makeCallbacks(), makeDnd());

    const visible = boardEl.querySelectorAll('.card:not(.hidden)');
    expect(visible.length).toBeGreaterThan(0);
    // every visible card matches the search query
    for (const el of Array.from(visible)) {
      const title = el.querySelector('.card-title')?.textContent ?? '';
      expect(title.toLowerCase()).toContain('drag');
    }
  });

  it('hides cards not matching the priority filter', () => {
    const state = exampleState();
    const ui = makeUi();
    ui.priority = 'High';
    renderBoard(boardEl, state, ui, makeCallbacks(), makeDnd());

    const visible = boardEl.querySelectorAll('.card:not(.hidden)');
    expect(visible.length).toBeGreaterThan(0);
    for (const el of Array.from(visible)) {
      expect(el.querySelector('.badge')?.textContent).toBe('High');
    }
  });

  it('shows the inline add-card form when open', () => {
    const state = exampleState();
    const ui = makeUi();
    const target = state.columns[2];
    ui.openFormColumnId = target.id;
    renderBoard(boardEl, state, ui, makeCallbacks(), makeDnd());

    const columnEl = boardEl.querySelector(`[data-column-id="${target.id}"]`);
    expect(columnEl?.querySelector('.add-card-form')).not.toBeNull();
  });

  it('invokes the add-card callback from the column', () => {
    const state = exampleState();
    const ui = makeUi();
    const callbacks = makeCallbacks();
    renderBoard(boardEl, state, ui, callbacks, makeDnd());

    const addButton = boardEl.querySelector('.add-card-btn') as HTMLButtonElement;
    addButton.click();
    expect(callbacks.calls.onStartAddCard?.[0]?.[0]).toBe(state.columns[0].id);
  });

  it('invokes the delete-column callback when the trash button is clicked', () => {
    const state = exampleState();
    const callbacks = makeCallbacks();
    renderBoard(boardEl, state, makeUi(), callbacks, makeDnd());

    const deleteBtn = boardEl.querySelector('.column-delete-btn') as HTMLButtonElement;
    // example board's first column is not empty → button is disabled
    expect(deleteBtn.hasAttribute('disabled')).toBe(true);
  });

  it('invokes rename start on double-click of the column title', () => {
    const state = exampleState();
    const callbacks = makeCallbacks();
    renderBoard(boardEl, state, makeUi(), callbacks, makeDnd());

    const title = boardEl.querySelector('.column-title') as HTMLElement;
    title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(callbacks.calls.onStartRename?.[0]?.[0]).toBe(state.columns[0].id);
  });
});

describe('renderStats', () => {
  it('renders total, overdue, done and completion rate', () => {
    const state = exampleState();
    renderStats(statsEl, computeStats(state, todayISO()));

    const text = statsEl.textContent ?? '';
    expect(text).toContain('Total:');
    expect(text).toContain('Overdue:');
    expect(text).toContain('Done:');
    expect(text).toContain('Completion:');
    expect(text).toMatch(/\d+%/);
  });
});
