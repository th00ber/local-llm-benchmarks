// ============================================================
// Main — DOM wiring: rendering, drag & drop, inline forms,
// filtering UI, theme toggle. Pure logic lives in logic.ts /
// store.ts and is covered by vitest.
// ============================================================

import { BoardStore } from './store';
import {
  THEME_KEY,
  cardMatches,
  computeStats,
  isOverdue,
  todayISO,
} from './logic';
import type { Card, Column, Priority } from './types';
import './styles.css';

// ------------------------------------------------------------
// State (UI-local state + the board store)
// ------------------------------------------------------------

const store = new BoardStore({ storage: window.localStorage });

let searchQuery = '';
let priorityFilter: 'All' | Priority = 'All';
/** id of the column whose "add card" inline form is open, if any */
let openFormColumnId: string | null = null;

const boardEl = document.getElementById('board') as HTMLElement;
const statsEl = document.getElementById('stats') as HTMLElement;
const searchEl = document.getElementById('search') as HTMLInputElement;
const priorityFilterEl = document.getElementById('priority-filter') as HTMLSelectElement;
const themeToggleEl = document.getElementById('theme-toggle') as HTMLButtonElement;

// ------------------------------------------------------------
// Persistence — theme preference
// ------------------------------------------------------------

function applyTheme(theme: 'dark' | 'light'): void {
  document.documentElement.setAttribute('data-theme', theme);
  themeToggleEl.textContent = theme === 'dark' ? '☀️' : '🌙';
  themeToggleEl.setAttribute(
    'aria-label',
    theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
  );
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* ignore */
  }
}

const savedTheme = (() => {
  try {
    return window.localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
})();
applyTheme(savedTheme === 'light' ? 'light' : 'dark');

themeToggleEl.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

// ------------------------------------------------------------
// Filtering UI
// ------------------------------------------------------------

searchEl.addEventListener('input', () => {
  searchQuery = searchEl.value;
  render();
});

priorityFilterEl.addEventListener('change', () => {
  priorityFilter = priorityFilterEl.value as 'All' | Priority;
  render();
});

// ------------------------------------------------------------
// Rendering
// ------------------------------------------------------------

function render(): void {
  boardEl.innerHTML = '';
  for (const column of store.state.columns) {
    boardEl.appendChild(renderColumn(column));
  }
  boardEl.appendChild(renderAddColumnButton());
  renderStats();
}

function renderStats(): void {
  const stats = computeStats(store.state.columns, todayISO());
  statsEl.innerHTML = '';
  statsEl.appendChild(statItem('Total', String(stats.total), ''));
  statsEl.appendChild(statItem('Overdue', String(stats.overdue), stats.overdue > 0 ? 'stat-danger' : ''));
  statsEl.appendChild(statItem('Done', String(stats.done), 'stat-ok'));
  statsEl.appendChild(statItem('Completion', `${stats.completionRate}%`, 'stat-accent'));
}

function statItem(label: string, value: string, extraClass: string): HTMLElement {
  const el = document.createElement('div');
  el.className = `stat ${extraClass}`.trim();
  const v = document.createElement('span');
  v.className = 'stat-value';
  v.textContent = value;
  const l = document.createElement('span');
  l.className = 'stat-label';
  l.textContent = label;
  el.append(v, l);
  return el;
}

// ------------------------------------------------------------
// Rendering — columns
// ------------------------------------------------------------

function renderColumn(column: Column): HTMLElement {
  const section = document.createElement('section');
  section.className = 'column';
  section.dataset.columnId = column.id;

  // --- Header (double-click to rename) ---
  const header = document.createElement('header');
  header.className = 'column-header';

  const title = document.createElement('h2');
  title.className = 'column-title';
  title.textContent = column.name;
  title.title = 'Double-click to rename';
  title.addEventListener('dblclick', () => startColumnRename(title, column));

  const count = document.createElement('span');
  count.className = 'column-count';
  count.textContent = String(column.cards.length);

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'column-delete';
  deleteBtn.type = 'button';
  deleteBtn.textContent = '🗑';
  deleteBtn.title = 'Delete column (only when empty)';
  deleteBtn.addEventListener('click', () => {
    if (!store.deleteColumn(column.id)) {
      // Not empty → refuse with a shake animation.
      section.classList.remove('shake');
      void section.offsetWidth; // restart animation
      section.classList.add('shake');
    }
  });

  header.append(title, count, deleteBtn);

  // --- Card list ---
  const list = document.createElement('div');
  list.className = 'card-list';
  list.dataset.columnId = column.id;

  const visibleCards = column.cards.filter((card) =>
    cardMatches(card, searchQuery, priorityFilter),
  );
  for (const card of visibleCards) {
    list.appendChild(renderCard(card, column));
  }

  // --- Inline "add card" form ---
  if (openFormColumnId === column.id) {
    list.appendChild(renderCardForm(column));
  }

  // --- Add card button ---
  const addBtn = document.createElement('button');
  addBtn.className = 'add-card-btn';
  addBtn.type = 'button';
  addBtn.textContent = '＋ Add card';
  addBtn.addEventListener('click', () => {
    openFormColumnId = openFormColumnId === column.id ? null : column.id;
    render();
  });

  section.append(header, list, addBtn);
  attachColumnDragHandlers(section, list, column);
  return section;
}

function startColumnRename(titleEl: HTMLElement, column: Column): void {
  const input = document.createElement('input');
  input.className = 'column-rename-input';
  input.type = 'text';
  input.value = column.name;
  titleEl.replaceWith(input);
  input.focus();
  input.select();

  const commit = (): void => {
    store.renameColumn(column.id, input.value);
    render();
  };
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') commit();
    if (e.key === 'Escape') render();
  });
}

function renderAddColumnButton(): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'add-column-wrap';

  const btn = document.createElement('button');
  btn.className = 'add-column-btn';
  btn.type = 'button';
  btn.textContent = '＋ Add Column';
  btn.addEventListener('click', () => {
    const input = document.createElement('input');
    input.className = 'column-rename-input new-column-input';
    input.type = 'text';
    input.placeholder = 'Column name…';
    wrap.replaceChildren(input);
    input.focus();

    const create = (): void => {
      const name = input.value.trim();
      if (name !== '') store.addColumn(name);
      render();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') create();
      if (e.key === 'Escape') render();
    });
    input.addEventListener('blur', () => {
      if (input.isConnected) render();
    });
  });

  wrap.appendChild(btn);
  return wrap;
}

// ------------------------------------------------------------
// Rendering — cards
// ------------------------------------------------------------

function renderCard(card: Card, column: Column): HTMLElement {
  const el = document.createElement('article');
  el.className = 'card';
  el.draggable = true;
  el.dataset.cardId = card.id;

  // Done column → muted style + strikethrough title
  if (isDoneColumn(column)) el.classList.add('card-done');

  // --- Top row: title + delete button (visible on hover) ---
  const top = document.createElement('div');
  top.className = 'card-top';

  const titleEl = document.createElement('h3');
  titleEl.className = 'card-title';
  titleEl.textContent = card.title;

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'card-delete';
  deleteBtn.type = 'button';
  deleteBtn.textContent = '✕';
  deleteBtn.title = 'Delete card';
  deleteBtn.addEventListener('click', () => {
    // Fade-out animation, then remove from state.
    el.classList.add('removing');
    window.setTimeout(() => store.deleteCard(card.id), 200);
  });

  top.append(titleEl, deleteBtn);

  // --- Meta row: priority badge + due date ---
  const meta = document.createElement('div');
  meta.className = 'card-meta';

  const badge = document.createElement('span');
  badge.className = `badge badge-${card.priority.toLowerCase()}`;
  badge.textContent = card.priority;
  meta.appendChild(badge);

  if (card.dueDate !== '') {
    const due = document.createElement('span');
    const overdue = isOverdue(card.dueDate);
    due.className = `card-due${overdue ? ' overdue' : ''}`;
    due.textContent = overdue ? `⚠️ ${card.dueDate}` : `📅 ${card.dueDate}`;
    meta.appendChild(due);
  }

  el.append(top, meta);

  // --- Optional description: collapsible detail below the title ---
  if (card.description !== '') {
    const details = document.createElement('details');
    details.className = 'card-desc';
    const summary = document.createElement('summary');
    summary.textContent = 'Details';
    const body = document.createElement('p');
    body.textContent = card.description;
    details.append(summary, body);
    el.appendChild(details);
  }

  attachCardDragHandlers(el);
  return el;
}

function isDoneColumn(column: Column): boolean {
  return column.name.toLowerCase() === 'done';
}

// ------------------------------------------------------------
// Rendering — inline add-card mini form (no browser prompt())
// ------------------------------------------------------------

function renderCardForm(column: Column): HTMLElement {
  const form = document.createElement('form');
  form.className = 'card-form';
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const title = String(data.get('title') ?? '');
    if (title.trim() === '') return; // title required
    const created = store.addCard(column.id, {
      title,
      description: String(data.get('description') ?? ''),
      priority: String(data.get('priority') ?? 'Medium') as Priority,
      dueDate: String(data.get('dueDate') ?? ''),
    });
    if (created) {
      openFormColumnId = null;
      render();
    }
  });

  const titleInput = document.createElement('input');
  titleInput.name = 'title';
  titleInput.className = 'form-title';
  titleInput.placeholder = 'Title (required)';
  titleInput.required = true;

  const row = document.createElement('div');
  row.className = 'form-row';

  const prioritySelect = document.createElement('select');
  prioritySelect.name = 'priority';
  for (const p of ['Low', 'Medium', 'High'] as const) {
    const opt = document.createElement('option');
    opt.value = p;
    opt.textContent = p;
    if (p === 'Medium') opt.selected = true;
    prioritySelect.appendChild(opt);
  }

  const dueInput = document.createElement('input');
  dueInput.name = 'dueDate';
  dueInput.type = 'date';
  dueInput.title = 'Due date (optional)';

  row.append(prioritySelect, dueInput);

  const descArea = document.createElement('textarea');
  descArea.name = 'description';
  descArea.placeholder = 'Description (optional)';
  descArea.rows = 2;

  const buttons = document.createElement('div');
  buttons.className = 'form-buttons';

  const saveBtn = document.createElement('button');
  saveBtn.type = 'submit';
  saveBtn.className = 'btn-primary';
  saveBtn.textContent = 'Save';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn-ghost';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', () => {
    openFormColumnId = null;
    render();
  });

  buttons.append(saveBtn, cancelBtn);
  form.append(titleInput, row, descArea, buttons);
  // Focus the title once attached.
  window.setTimeout(() => titleInput.focus(), 0);
  return form;
}

// ------------------------------------------------------------
// Drag & Drop — native HTML5 API
// ------------------------------------------------------------

/** Shared floating insertion indicator shown between cards. */
const dropIndicator = document.createElement('div');
dropIndicator.className = 'drop-indicator';

let draggedCardId: string | null = null;

function clearDragVisuals(): void {
  dropIndicator.remove();
  document.querySelectorAll('.column.drag-over').forEach((el) => el.classList.remove('drag-over'));
  document.querySelectorAll('.card.dragging').forEach((el) => el.classList.remove('dragging'));
}

function attachCardDragHandlers(el: HTMLElement): void {
  el.addEventListener('dragstart', (e) => {
    draggedCardId = el.dataset.cardId ?? null;
    el.classList.add('dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', draggedCardId ?? '');
    }
  });
  el.addEventListener('dragend', () => {
    draggedCardId = null;
    clearDragVisuals();
  });
}

function attachColumnDragHandlers(section: HTMLElement, list: HTMLElement, column: Column): void {
  section.addEventListener('dragover', (e) => {
    if (!draggedCardId) return;
    e.preventDefault(); // allow dropping
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';

    // Highlight the target column (drop-zone pulse).
    document
      .querySelectorAll('.column.drag-over')
      .forEach((el) => el.classList.remove('drag-over'));
    section.classList.add('drag-over');

    // Insertion indicator: place it before the card whose vertical
    // midpoint is below the cursor, or append at the end.
    const cards = Array.from(list.querySelectorAll<HTMLElement>('.card:not(.dragging)'));
    const afterEl = cards.find((card) => {
      const rect = card.getBoundingClientRect();
      return e.clientY < rect.top + rect.height / 2;
    });
    if (afterEl) list.insertBefore(dropIndicator, afterEl);
    else list.appendChild(dropIndicator);
  });

  section.addEventListener('dragleave', (e) => {
    // Only clear when the pointer actually left the column.
    if (!section.contains(e.relatedTarget as Node | null)) {
      section.classList.remove('drag-over');
      if (dropIndicator.parentElement === list) dropIndicator.remove();
    }
  });

  section.addEventListener('drop', (e) => {
    e.preventDefault();
    const cardId = e.dataTransfer?.getData('text/plain') || draggedCardId;
    if (!cardId) return;

    // Compute the insertion index from the indicator position.
    let index = 0;
    for (const child of Array.from(list.children)) {
      if (child === dropIndicator) break;
      if (child.classList.contains('card')) index += 1;
    }
    store.moveCard(cardId, column.id, index);
    clearDragVisuals();
  });
}

// ------------------------------------------------------------
// Boot
// ------------------------------------------------------------

store.subscribe(render);
render();