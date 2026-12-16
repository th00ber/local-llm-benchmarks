/**
 * Application bootstrap.
 *
 * Responsibilities:
 *  - Hold the persisted BoardState + ephemeral UiState
 *  - Wire header controls (search, priority filter, theme toggle)
 *  - Serve the render layer and persist every change
 */
import {
  addCard,
  addColumn,
  computeStats,
  createExampleBoard,
  deleteCard,
  deleteColumn,
  findColumn,
  moveCard,
  renameColumn,
  todayISO,
} from './board';
import { DndController } from './dnd';
import { loadState, loadTheme, saveState, saveTheme, type Theme } from './persistence';
import { renderBoard, renderStats, type BoardCallbacks, type UiState } from './render';
import type { BoardState, Priority } from './types';

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state: BoardState = loadState() ?? createExampleBoard();

const ui: UiState = {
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

let theme: Theme = loadTheme();

// ---------------------------------------------------------------------------
// DOM references (static shell from index.html)
// ---------------------------------------------------------------------------

const boardEl = document.getElementById('board') as HTMLElement;
const statsBarEl = document.getElementById('stats-bar') as HTMLElement;
const searchInput = document.getElementById('search-input') as HTMLInputElement;
const priorityFilter = document.getElementById('priority-filter') as HTMLSelectElement;
const themeToggle = document.getElementById('theme-toggle') as HTMLButtonElement;

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function applyTheme(): void {
  document.documentElement.setAttribute('data-theme', theme);
  const icon = themeToggle.querySelector('.theme-icon') as HTMLElement | null;
  if (icon) icon.textContent = theme === 'dark' ? '☀' : '☾';
  themeToggle.title = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  themeToggle.setAttribute('aria-label', themeToggle.title);
}

function render(): void {
  renderBoard(boardEl, state, ui, callbacks, dnd);
  renderStats(statsBarEl, computeStats(state, todayISO()));
}

function commit(): void {
  saveState(state);
  render();
}

// ---------------------------------------------------------------------------
// Drag & drop
// ---------------------------------------------------------------------------

const dnd = new DndController({
  onDragStart: () => undefined,
  onDragEnd: () => undefined,
  onDrop: (columnId, cardId, index) => {
    const next = moveCard(state, cardId, columnId, index);
    if (next) {
      state = next;
      commit();
    }
  },
});

// ---------------------------------------------------------------------------
// Callbacks wired to the board UI
// ---------------------------------------------------------------------------

const callbacks: BoardCallbacks = {
  // ---- columns ----------------------------------------------------------
  onStartRename: (columnId) => {
    ui.renamingColumnId = columnId;
    const col = findColumn(state, columnId);
    ui.pendingRename = col?.title ?? '';
    render();
  },
  onRenameInput: (value) => {
    ui.pendingRename = value; // keep typing without re-rendering
  },
  onRenameSubmit: (columnId, title) => {
    ui.renamingColumnId = null;
    ui.pendingRename = '';
    state = renameColumn(state, columnId, title);
    commit();
  },
  onRenameCancel: () => {
    ui.renamingColumnId = null;
    ui.pendingRename = '';
    render();
  },
  onDeleteColumn: (columnId) => {
    const next = deleteColumn(state, columnId);
    if (next) {
      state = next;
      commit();
    }
  },
  onStartAddColumn: () => {
    ui.addingColumn = true;
    ui.pendingNewColumn = '';
    render();
  },
  onNewColumnInput: (value) => {
    ui.pendingNewColumn = value;
  },
  onAddColumnSubmit: (title) => {
    ui.addingColumn = false;
    ui.pendingNewColumn = '';
    const trimmed = title.trim();
    if (!trimmed) {
      render();
      return;
    }
    state = addColumn(state, trimmed);
    commit();
  },
  onAddColumnCancel: () => {
    ui.addingColumn = false;
    ui.pendingNewColumn = '';
    render();
  },

  // ---- cards --------------------------------------------------------------
  onStartAddCard: (columnId) => {
    ui.openFormColumnId = columnId;
    ui.pendingCard = { title: '', description: '', priority: 'Medium', dueDate: '' };
    render();
  },
  onCardFormInput: (patch) => {
    Object.assign(ui.pendingCard, patch);
  },
  onSaveCard: (columnId) => {
    const title = ui.pendingCard.title.trim();
    if (!title) {
      // Required — keep the form open and refocus the title input.
      const input = boardEl.querySelector('.add-card-form .title-input') as HTMLInputElement | null;
      input?.focus();
      return;
    }
    state = addCard(state, columnId, {
      title,
      description: ui.pendingCard.description,
      priority: ui.pendingCard.priority,
      dueDate: ui.pendingCard.dueDate || null,
    });
    ui.openFormColumnId = null;
    ui.pendingCard = { title: '', description: '', priority: 'Medium', dueDate: '' };
    commit();
  },
  onCancelAddCard: () => {
    ui.openFormColumnId = null;
    ui.pendingCard = { title: '', description: '', priority: 'Medium', dueDate: '' };
    render();
  },
  onDeleteCard: (cardId) => {
    state = deleteCard(state, cardId);
    commit();
  },
  onToggleDescription: (cardId, open) => {
    if (open) ui.openDescriptions.add(cardId);
    else ui.openDescriptions.delete(cardId);
  },

  // ---- drag & drop callbacks (the controller handles the mechanics) -------
  onDragStart: () => undefined,
  onDragEnd: () => undefined,
};

// ---------------------------------------------------------------------------
// Header controls
// ---------------------------------------------------------------------------

searchInput.addEventListener('input', () => {
  ui.query = searchInput.value;
  render();
});

priorityFilter.addEventListener('change', () => {
  ui.priority = priorityFilter.value as Priority | 'All';
  render();
});

themeToggle.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  saveTheme(theme);
  applyTheme();
});

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

applyTheme();
render();
