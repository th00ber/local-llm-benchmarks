// ============================================================
// Kanban Board — browser entry point (DOM layer).
// All business logic lives in the pure modules (state, filter,
// stats, persistence); this file only wires them to the page.
//
// Sections:
//   1. State & commit loop
//   2. Tiny DOM helpers
//   3. Theme (dark / light)
//   4. Rendering — board, columns, cards
//   5. Add-card inline form
//   6. Column rename + "Add Column" zone
//   7. Drag & drop (native HTML5 API)
//   8. Filtering & search wiring
//   9. Statistics bar
//  10. Init
// ============================================================

import { filterCards, type PriorityFilter } from './filter';
import { loadState, saveState, THEME_KEY, type KeyValueStorage } from './persistence';
import {
  addCard,
  addColumn,
  createInitialState,
  deleteCard,
  deleteColumn,
  isDoneColumn,
  moveCardBefore,
  renameColumn,
} from './state';
import { computeStats } from './stats';
import type { BoardState, Card, Column, Priority } from './types';
import { PRIORITY_LABELS, PRIORITIES } from './types';
import { isOverdue, todayISO } from './dates';

// ============================================================
// 1. State & commit loop
// ============================================================
const storage: KeyValueStorage = window.localStorage;

let state: BoardState = createInitialState();
let searchQuery = '';
let priorityFilter: PriorityFilter = 'all';

/** Current filter options (shared by rendering and DnD). */
function currentFilters() {
  return { search: searchQuery, priority: priorityFilter };
}

/**
 * Single mutation entry point: swap the state, persist it to
 * localStorage, then re-render board + stats.
 */
function commit(next: BoardState): void {
  if (next === state) return; // no-op operation — skip work
  state = next;
  saveState(storage, state); // Persistence: auto-save after every change
  renderBoard();
  renderStats();
}

// ============================================================
// 2. Tiny DOM helpers
// ============================================================
interface ElOptions {
  class?: string;
  text?: string;
  attrs?: Record<string, string>;
}

/** Create an element with optional class / text / attributes. */
function el(tag: string, opts: ElOptions = {}): HTMLElement {
  const node = document.createElement(tag);
  if (opts.class) node.className = opts.class;
  if (opts.text !== undefined) node.textContent = opts.text;
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) node.setAttribute(k, v);
  return node;
}

/** Format an ISO due date as e.g. "Jul 12" (falls back to raw value). */
function formatDueDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// ============================================================
// 3. Theme (dark / light) — persisted separately from the board
// ============================================================
let currentTheme: 'dark' | 'light' = 'dark';

function applyTheme(theme: 'dark' | 'light'): void {
  currentTheme = theme;
  document.documentElement.dataset.theme = theme;
  try {
    storage.setItem(THEME_KEY, theme);
  } catch {
    /* ignore */
  }
  const btn = document.getElementById('theme-toggle');
  if (btn) {
    // Show the icon of the theme you would switch TO.
    btn.textContent = theme === 'dark' ? '☀️' : '🌙';
    btn.setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`);
  }
}

function initTheme(): void {
  let saved: string | null = null;
  try {
    saved = storage.getItem(THEME_KEY);
  } catch {
    /* ignore */
  }
  applyTheme(saved === 'light' ? 'light' : 'dark'); // dark is the default

  const btn = document.getElementById('theme-toggle');
  if (btn) {
    btn.addEventListener('click', () => applyTheme(currentTheme === 'dark' ? 'light' : 'dark'));
  }
}

// ============================================================
// 4. Rendering — board, columns, cards
// ============================================================

/** Re-render the whole board from state + current filters. */
function renderBoard(): void {
  const host = document.getElementById('columns');
  if (!host) return;
  host.innerHTML = '';
  for (const col of state.columns) host.appendChild(renderColumn(col));
}

function renderColumn(col: Column): HTMLElement {
  const visibleCards = filterCards(col.cards, currentFilters());

  const colEl = el('section', { class: 'column glass' });
  colEl.dataset.columnId = col.id;

  // ---- Header: title (dbl-click to rename) · count · trash ----
  const header = el('div', { class: 'column-header' });

  const title = el('h2', { class: 'column-title', text: col.title, attrs: { title: 'Double-click to rename' } });
  title.addEventListener('dblclick', () => startRenameColumn(colEl, col));

  const count = el('span', { class: 'column-count', text: String(col.cards.length) });

  // Trash icon only exists for EMPTY columns (shown on hover via CSS).
  let trashBtn: HTMLButtonElement | null = null;
  if (col.cards.length === 0) {
    trashBtn = el('button', { class: 'icon-btn column-trash', text: '🗑', attrs: { 'aria-label': `Delete column ${col.title}` } }) as HTMLButtonElement;
    trashBtn.addEventListener('click', () => commit(deleteColumn(state, col.id)));
  }

  header.append(title, count);
  if (trashBtn) header.appendChild(trashBtn);

  // ---- Card list (only visible cards → no placeholder gaps) ----
  const list = el('div', { class: 'cards' });
  for (const card of visibleCards) list.appendChild(renderCard(card, col));

  // ---- "＋ Add card" button + inline mini-form holder ----
  const addArea = renderAddCardArea(col);

  colEl.append(header, list, addArea);

  // Drag & drop listeners live on the whole column (see section 7).
  attachColumnDnd(colEl, list);
  return colEl;
}

function priorityBadge(priority: Priority): HTMLElement {
  const badge = el('span', { class: `badge badge--${priority}`, text: PRIORITY_LABELS[priority] });
  return badge;
}

function dueChip(card: Card): HTMLElement | null {
  if (!card.dueDate) return null;
  const overdue = isOverdue(card.dueDate, todayISO());
  const chip = el(
    'span',
    overdue ? { class: 'due due--overdue', text: `⚠️ ${formatDueDate(card.dueDate)}` } : { class: 'due', text: formatDueDate(card.dueDate) },
  );
  chip.title = overdue ? `Overdue since ${card.dueDate}` : `Due on ${card.dueDate}`;
  return chip;
}

function renderCard(card: Card, col: Column): HTMLElement {
  const cardEl = el('article', { class: 'card' + (isDoneColumn(col) ? ' card--done' : '') });
  cardEl.draggable = true;
  cardEl.dataset.cardId = card.id;

  // ---- Meta row: priority badge · due date · delete button ----
  const meta = el('div', { class: 'card-meta' });
  meta.appendChild(priorityBadge(card.priority));
  const chip = dueChip(card);
  if (chip) meta.appendChild(chip);

  const delBtn = el('button', { class: 'icon-btn card-delete', text: '✕', attrs: { 'aria-label': `Delete card ${card.title}` } }) as HTMLButtonElement;
  // Delete with a fade-out animation before the state actually changes.
  delBtn.addEventListener('click', () => removeCardWithFade(cardEl, card.id));
  meta.appendChild(delBtn);

  const titleEl = el('h3', { class: 'card-title', text: card.title });
  cardEl.append(meta, titleEl);

  // ---- Collapsible description (only when present) ----
  if (card.description !== '') {
    const toggle = el('button', { class: 'desc-toggle', text: 'Details ▾' }) as HTMLButtonElement;
    const wrap = el('div', { class: 'card-desc-wrap' }); // collapsed by default (0fr)
    const inner = el('div');
    inner.appendChild(el('p', { class: 'card-desc', text: card.description }));
    wrap.appendChild(inner);

    toggle.addEventListener('click', () => {
      const open = wrap.classList.toggle('open');
      toggle.textContent = open ? 'Details ▴' : 'Details ▾';
    });
    cardEl.append(toggle, wrap);
  }

  // ---- Drag events (native HTML5 DnD) ----
  cardEl.addEventListener('dragstart', (e) => onDragStart(e, card.id));
  cardEl.addEventListener('dragend', onDragEnd);

  return cardEl;
}

/** Fade the card out, then remove it from state. */
function removeCardWithFade(cardEl: HTMLElement, cardId: string): void {
  if (cardEl.classList.contains('removing')) return; // ignore double clicks
  cardEl.classList.add('removing');
  window.setTimeout(() => commit(deleteCard(state, cardId)), 200);
}

// ============================================================
// 5. Add-card inline mini-form (no browser prompt())
// ============================================================

function renderAddCardArea(col: Column): HTMLElement {
  const wrap = el('div', { class: 'add-card-area' });
  const btn = el('button', { class: 'add-card-btn', text: '＋ Add card' }) as HTMLButtonElement;
  let formEl: HTMLElement | null = null;

  function closeForm(): void {
    if (formEl) {
      formEl.remove();
      formEl = null;
    }
    btn.style.display = '';
  }

  function openForm(): void {
    if (formEl) return;
    btn.style.display = 'none';
    formEl = buildAddCardForm(col.id, closeForm);
    wrap.appendChild(formEl);
    const firstInput = formEl.querySelector('input');
    if (firstInput) firstInput.focus();
  }

  btn.addEventListener('click', openForm);
  wrap.appendChild(btn);
  return wrap;
}

function buildAddCardForm(columnId: string, onDone: () => void): HTMLElement {
  const form = el('div', { class: 'card-form glass' });

  const titleInput = el('input', { attrs: { type: 'text', placeholder: 'Card title…', maxlength: '120' } }) as HTMLInputElement;

  const prioritySelect = el('select', { attrs: { 'aria-label': 'Priority' } }) as HTMLSelectElement;
  for (const p of PRIORITIES) {
    const opt = el('option', { text: PRIORITY_LABELS[p] }) as HTMLOptionElement;
    opt.value = p;
    if (p === 'medium') opt.selected = true; // sensible default
    prioritySelect.appendChild(opt);
  }

  const dateInput = el('input', { attrs: { type: 'date' } }) as HTMLInputElement;
  const descArea = el('textarea', { attrs: { placeholder: 'Description (optional)', rows: '2' } }) as HTMLTextAreaElement;

  const actions = el('div', { class: 'form-actions' });
  const saveBtn = el('button', { class: 'btn btn--primary', text: 'Save card' }) as HTMLButtonElement;
  const cancelBtn = el('button', { class: 'btn', text: 'Cancel' }) as HTMLButtonElement;
  actions.append(saveBtn, cancelBtn);

  function submit(): void {
    if (!titleInput.value.trim()) {
      titleInput.classList.add('invalid');
      titleInput.focus();
      return;
    }
    commit(
      addCard(state, columnId, {
        title: titleInput.value,
        priority: prioritySelect.value as Priority,
        dueDate: dateInput.value,
        description: descArea.value,
      }),
    );
    // commit() re-renders the board (form disappears); onDone is a no-op safety.
    onDone();
  }

  saveBtn.addEventListener('click', submit);
  cancelBtn.addEventListener('click', () => {
    onDone();
    renderBoard(); // no state change → refresh manually to restore the button
  });
  titleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
    else if (e.key === 'Escape') cancelBtn.click();
  });

  form.append(titleInput, prioritySelect, dateInput, descArea, actions);
  return form;
}

// ============================================================
// 6. Column rename + "Add Column" zone
// ============================================================

/** Replace the column title with an input (Enter/blur saves, Esc cancels). */
function startRenameColumn(colEl: HTMLElement, col: Column): void {
  const titleEl = colEl.querySelector('.column-title');
  if (!titleEl || titleEl.querySelector('input')) return; // already editing

  const input = el('input', { class: 'rename-input' }) as HTMLInputElement;
  input.value = col.title;
  input.maxLength = 40;
  titleEl.textContent = '';
  titleEl.appendChild(input);
  input.focus();
  input.select();

  let finished = false;
  function finish(save: boolean): void {
    if (finished) return;
    finished = true;
    const value = input.value.trim();
    const next = save && value !== '' ? renameColumn(state, col.id, value) : state;
    if (next === state) renderBoard(); // no-op (e.g. unchanged title) → restore title text
    else commit(next); // re-renders the new title
  }

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') finish(true);
    else if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
}

/** The static "＋ Add Column" zone at the end of the board. */
function initAddColumnZone(): void {
  const zoneEl = document.getElementById('add-column-zone');
  if (!zoneEl) return;
  const zone: HTMLElement = zoneEl; // narrowed const, visible to the closures below

  function showButton(): void {
    zone.innerHTML = '';
    const btn = el('button', { class: 'add-column-btn glass', text: '＋ Add Column' }) as HTMLButtonElement;
    btn.addEventListener('click', showForm);
    zone.appendChild(btn);
  }

  function showForm(): void {
    zone.innerHTML = '';
    const box = el('div', { class: 'add-column-form glass' });
    const input = el('input', { attrs: { type: 'text', placeholder: 'Column name…', maxlength: '40' } }) as HTMLInputElement;

    const actions = el('div', { class: 'form-actions' });
    const addBtn = el('button', { class: 'btn btn--primary', text: 'Add' }) as HTMLButtonElement;
    const cancelBtn = el('button', { class: 'btn', text: 'Cancel' }) as HTMLButtonElement;
    actions.append(addBtn, cancelBtn);

    function submit(): void {
      if (!input.value.trim()) {
        input.classList.add('invalid');
        input.focus();
        return;
      }
      commit(addColumn(state, input.value)); // re-renders columns only…
      showButton(); // …so reset this static zone manually
    }

    addBtn.addEventListener('click', submit);
    cancelBtn.addEventListener('click', showButton);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
      else if (e.key === 'Escape') showButton();
    });

    box.append(input, actions);
    zone.appendChild(box);
    input.focus();
  }

  showButton();
}

// ============================================================
// 7. Drag & drop — native HTML5 API, no libraries
// ============================================================
let draggingCardId: string | null = null;
const dropIndicator = el('div', { class: 'drop-indicator' }); // single reusable element

function onDragStart(e: DragEvent, cardId: string): void {
  draggingCardId = cardId;
  if (e.dataTransfer) {
    e.dataTransfer.setData('text/plain', cardId);
    e.dataTransfer.effectAllowed = 'move';
  }
  const node = e.currentTarget as HTMLElement | null;
  // Defer the class so the browser captures a clean drag ghost.
  requestAnimationFrame(() => node?.classList.add('dragging'));
}

function onDragEnd(): void {
  draggingCardId = null;
  clearDropHighlights();
  // If the drag ended outside a column, no re-render happened —
  // restore the card's normal appearance.
  document.querySelectorAll('.card.dragging').forEach((n) => n.classList.remove('dragging'));
}

/** Remove the pulse highlight and take the indicator out of the DOM. */
function clearDropHighlights(): void {
  document.querySelectorAll('.column.drag-over').forEach((n) => n.classList.remove('drag-over'));
  dropIndicator.remove();
}

/**
 * Given a vertical pointer position inside a card list, find the
 * visible card that should come AFTER the dragged one (null = end).
 */
function getInsertionRef(list: HTMLElement, clientY: number): HTMLElement | null {
  const cards = Array.from(list.querySelectorAll<HTMLElement>('.card:not(.dragging)'));
  for (const c of cards) {
    const r = c.getBoundingClientRect();
    if (clientY < r.top + r.height / 2) return c; // above this card's midpoint
  }
  return null; // below every card → insert at the end
}

function attachColumnDnd(colEl: HTMLElement, list: HTMLElement): void {
  colEl.addEventListener('dragover', (e) => {
    if (!draggingCardId) return;
    e.preventDefault(); // required to allow dropping
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';

    // Highlight exactly one target column at a time.
    document.querySelectorAll('.column.drag-over').forEach((n) => {
      if (n !== colEl) n.classList.remove('drag-over');
    });
    colEl.classList.add('drag-over');

    // Position the insertion indicator inside the card list.
    const ref = getInsertionRef(list, e.clientY);
    if (ref) list.insertBefore(dropIndicator, ref);
    else list.appendChild(dropIndicator);
  });

  colEl.addEventListener('drop', (e) => {
    e.preventDefault();
    const cardId = draggingCardId ?? (e.dataTransfer?.getData('text/plain') || null);
    clearDropHighlights();
    draggingCardId = null;
    if (!cardId) return;

    // Map the visible insertion point back to a real state index.
    const colId = colEl.dataset.columnId;
    if (!colId) return;
    const ref = getInsertionRef(list, e.clientY);
    const beforeId = ref ? (ref.dataset.cardId ?? null) : null;
    commit(moveCardBefore(state, cardId, colId, beforeId));
  });

  // Clear the highlight when the pointer leaves the column entirely.
  colEl.addEventListener('dragleave', (e) => {
    const related = e.relatedTarget as Node | null;
    if (related && colEl.contains(related)) return; // still inside
    colEl.classList.remove('drag-over');
    if (dropIndicator.parentElement === list) dropIndicator.remove();
  });
}

// ============================================================
// 8. Filtering & search wiring (header controls are static, so
//    re-rendering the board never steals focus from them)
// ============================================================
function initSearchAndFilter(): void {
  const searchInput = document.getElementById('search') as HTMLInputElement | null;
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value; // real-time, case-insensitive in filterCards()
      renderBoard();
    });
  }

  const prioritySelect = document.getElementById('priority-filter') as HTMLSelectElement | null;
  if (prioritySelect) {
    prioritySelect.addEventListener('change', () => {
      priorityFilter = prioritySelect.value as PriorityFilter;
      renderBoard();
    });
  }
}

// ============================================================
// 9. Statistics bar (fixed at the bottom of the viewport)
// ============================================================
function setText(id: string, text: string): void {
  const node = document.getElementById(id);
  if (node) node.textContent = text;
}

function renderStats(): void {
  const s = computeStats(state);
  setText('stat-total', String(s.total));
  setText('stat-overdue', String(s.overdue));
  setText('stat-done', String(s.done));
  setText('stat-rate', `${s.completionRate}%`);

  // Emphasize the overdue counter when it is non-zero.
  const overdueEl = document.getElementById('stat-overdue');
  if (overdueEl) overdueEl.classList.toggle('is-alert', s.overdue > 0);
}

// ============================================================
// 10. Init — restore persisted state, then render everything
// ============================================================
function main(): void {
  const saved = loadState(storage); // Persistence: restore on page load
  state = saved ?? createInitialState(); // no/invalid save → example board

  initTheme();
  initSearchAndFilter();
  initAddColumnZone();
  renderBoard();
  renderStats();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main);
} else {
  main();
}
