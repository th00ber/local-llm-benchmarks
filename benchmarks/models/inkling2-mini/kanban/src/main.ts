// ============================================================
// Main — app shell: state, rendering, events, persistence, theme
// ============================================================

import './styles.css';
import type { BoardState, Filters, Priority } from './types';
import {
  seedBoard,
  addColumn,
  renameColumn,
  deleteColumn,
  addCard,
  deleteCard,
  moveCard,
} from './store';
import { loadState, saveState, loadTheme, saveTheme } from './persistence';
import type { UI as UIFlags } from './render';
import { renderBoard, renderStats } from './render';
import { attachDragAndDrop } from './dnd';

// --- App state ────────────────────────────────────────--------

let state: BoardState = loadState() ?? seedBoard();
let filters: Filters = { search: '', priority: 'All' };
const collapsed = new Set<string>(); // collapsible description ui state (not persisted)
let ui: UIFlags = { addingColumn: false, addingCardTo: null, renamingColumn: null };

const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
let theme: 'dark' | 'light' = loadTheme() ?? (prefersDark ? 'dark' : 'light');

// --- DOM handles ────────────────────────────────────────-------

const boardEl = document.getElementById('board') as HTMLElement;
const statsFooter = document.getElementById('stats-bar') as HTMLElement;
const searchInput = document.getElementById('search-input') as HTMLInputElement;
const prioritySelect = document.getElementById('priority-filter') as HTMLSelectElement;
const themeToggle = document.getElementById('theme-toggle') as HTMLButtonElement;

// --- Core helpers ────────────────────────────────────────------

function commit(newState: BoardState): void {
  state = newState;
  saveState(state);
  render();
}

function render(): void {
  document.documentElement.dataset.theme = theme;
  themeToggle.textContent = theme === 'dark' ? '☀️' : '🌙';
  themeToggle.setAttribute('aria-pressed', String(theme === 'light'));
  renderBoard(boardEl, state, filters, ui, collapsed);
  renderStats(statsFooter, state);
}

function applyTheme(t: 'dark' | 'light'): void {
  theme = t;
  saveTheme(theme);
  render();
}

function commitRenameFromInput(input: HTMLInputElement): void {
  const columnEl = input.closest<HTMLElement>('.column');
  const columnId = columnEl?.dataset.columnId;
  if (!columnId) return;
  const before = state.columns.find((c) => c.id === columnId)?.title;
  const next = renameColumn(state, columnId, input.value);
  const after = next.columns.find((c) => c.id === columnId)?.title;
  ui = { ...ui, renamingColumn: null };
  if (before !== after) commit(next);
  else render();
}

// --- Header wiring ────────────────────────────────-------------

searchInput.addEventListener('input', () => {
  filters = { ...filters, search: searchInput.value };
  renderBoard(boardEl, state, filters, ui, collapsed);
});

prioritySelect.addEventListener('change', () => {
  filters = { ...filters, priority: prioritySelect.value as Priority | 'All' };
  renderBoard(boardEl, state, filters, ui, collapsed);
});

themeToggle.addEventListener('click', () => {
  applyTheme(theme === 'dark' ? 'light' : 'dark');
});

// --- Board events (delegated) ────────────────────────────────--

boardEl.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const actionBtn = target.closest<HTMLElement>('[data-action]');
  if (!actionBtn) return;
  const action = actionBtn.dataset.action!;
  const columnEl = target.closest<HTMLElement>('.column');
  const columnId = columnEl?.dataset.columnId ?? null;

  switch (action) {
    case 'add-card':
      if (!columnId) return;
      ui = { ...ui, addingCardTo: columnId, addingColumn: false };
      renderBoard(boardEl, state, filters, ui, collapsed);
      focusFirstInput(boardEl);
      break;

    case 'cancel-add-card':
      ui = { ...ui, addingCardTo: null };
      renderBoard(boardEl, state, filters, ui, collapsed);
      break;

    case 'add-column':
      ui = { ...ui, addingColumn: true, addingCardTo: null };
      renderBoard(boardEl, state, filters, ui, collapsed);
      focusFirstInput(boardEl);
      break;

    case 'cancel-add-column':
      ui = { ...ui, addingColumn: false };
      renderBoard(boardEl, state, filters, ui, collapsed);
      break;

    case 'delete-column': {
      if (!columnId) return;
      const isEmpty = !state.cards.some((c) => c.columnId === columnId);
      if (!isEmpty) {
        columnEl?.classList.add('shake');
        setTimeout(() => columnEl?.classList.remove('shake'), 400);
        return;
      }
      commit(deleteColumn(state, columnId));
      break;
    }

    case 'toggle-desc': {
      const cardEl = actionBtn.closest<HTMLElement>('.card');
      if (!cardEl) return;
      const id = cardEl.dataset.cardId!;
      if (collapsed.has(id)) collapsed.delete(id);
      else collapsed.add(id);
      renderBoard(boardEl, state, filters, ui, collapsed);
      break;
    }

    case 'delete-card': {
      const cardEl = actionBtn.closest<HTMLElement>('.card');
      if (!cardEl) return;
      const id = cardEl.dataset.cardId!;
      cardEl.classList.add('card-removing');
      setTimeout(() => commit(deleteCard(state, id)), 220);
      break;
    }
  }
});

boardEl.addEventListener('dblclick', (e) => {
  const target = e.target as HTMLElement;
  const title = target.closest<HTMLElement>('.column-title');
  if (!title) return;
  const columnEl = title.closest<HTMLElement>('.column');
  const columnId = columnEl?.dataset.columnId;
  if (!columnId) return;
  ui = { ...ui, renamingColumn: columnId };
  renderBoard(boardEl, state, filters, ui, collapsed);
  const input = boardEl.querySelector<HTMLInputElement>(
    `.column[data-column-id="${cssEscape(columnId)}"] .column-rename-input`,
  );
  input?.focus();
  input?.select();
});

boardEl.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement;
  if (!target.classList?.contains('column-rename-input')) return;
  if (e.key === 'Enter') {
    commitRenameFromInput(target as HTMLInputElement);
    e.preventDefault();
  } else if (e.key === 'Escape') {
    ui = { ...ui, renamingColumn: null };
    renderBoard(boardEl, state, filters, ui, collapsed);
  }
});

// Blur commits the rename
boardEl.addEventListener('focusout', (e) => {
  const target = e.target as HTMLElement;
  if (!target.classList?.contains('column-rename-input')) return;
  commitRenameFromInput(target as HTMLInputElement);
});

boardEl.addEventListener('submit', (e) => {
  const form = e.target as HTMLFormElement;
  if (!form.classList?.contains('card-form') && !form.classList?.contains('add-column-form')) return;
  e.preventDefault();

  if (form.classList.contains('add-column-form')) {
    const input = form.querySelector<HTMLInputElement>('.column-name-input');
    const name = input?.value ?? '';
    ui = { ...ui, addingColumn: false };
    const ok = addColumn(state, name);
    if (ok !== state) commit(ok);
    else render();
    return;
  }

  // card form
  const columnId = form.dataset.columnId;
  if (!columnId) return;
  const titleInput = form.querySelector<HTMLInputElement>('.card-title-input');
  const prioritySelectEl = form.querySelector<HTMLSelectElement>('.card-priority-input');
  const dateInput = form.querySelector<HTMLInputElement>('.card-date-input');
  const descInput = form.querySelector<HTMLTextAreaElement>('.card-desc-input');

  ui = { ...ui, addingCardTo: null };
  const ok = addCard(state, columnId, {
    title: titleInput?.value ?? '',
    description: descInput?.value ?? '',
    priority: (prioritySelectEl?.value as Priority) ?? 'Medium',
    dueDate: dateInput?.value || null,
  });
  if (ok !== state) commit(ok);
  else render();
});

// --- Drag & drop ────────────────────────────────────────--------

attachDragAndDrop(boardEl, {
  getState: () => state,
  getVisibleIds: () => {
    const q = filters.search.trim().toLowerCase();
    return new Set(
      state.cards
        .filter((c) => filters.priority === 'All' || c.priority === filters.priority)
        .filter((c) => !q || c.title.toLowerCase().includes(q))
        .map((c) => c.id),
    );
  },
  commitMove: (cardId, targetColumnId, targetIndex) => {
    const next = moveCard(state, cardId, targetColumnId, targetIndex);
    if (next !== state) commit(next);
  },
});

// --- Focus helpers ────────────────────────────────────────------

function focusFirstInput(root: HTMLElement): void {
  const input = root.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    '.card-title-input, .column-name-input, .column-rename-input',
  );
  input?.focus();
}

function cssEscape(value: string): string {
  return value.replace(/[^a-zA-Z0-9-_]/g, (ch) => `\\${ch.charCodeAt(0).toString(16)} `);
}

// --- Initial render ────────────────────────────────────────-----

render();
