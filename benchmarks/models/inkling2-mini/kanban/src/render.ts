// ============================================================
// Rendering — builds the board DOM from state (pure functions)
// ============================================================

import type { BoardState, Card, Filters, Stats } from './types';
import { cardsInColumn, computeStats, visibleCardIds, isOverdue } from './store';

/** Escape user-provided strings for safe innerHTML interpolation. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Transient UI flags (not persisted) that the renderer needs. */
export interface UI {
  addingColumn: boolean;
  addingCardTo: string | null;
  renamingColumn: string | null;
}

const PRIORITY_CLASS: Record<string, string> = {
  Low: 'low',
  Medium: 'medium',
  High: 'high',
};

function dueDateHtml(card: Card, isDone: boolean): string {
  if (!card.dueDate) return '';
  const overdue = isOverdue(card);
  const classes = ['due-date'];
  if (overdue) classes.push('is-overdue');
  if (isDone) classes.push('done-due');
  const warn = overdue ? ' ⚠️' : '';
  return `<span class="${classes.join(' ')}">📅 ${escapeHtml(card.dueDate)}${warn}</span>`;
}

function cardHtml(card: Card, visible: boolean, doneColId: string | null, collapsed: Set<string>): string {
  const isDone = card.columnId === doneColId;
  const classes = ['card'];
  if (!visible) classes.push('hidden');
  if (isDone) classes.push('done-card');
  if (isOverdue(card)) classes.push('overdue');

  const description = card.description.trim();
  const isCollapsed = collapsed.has(card.id);
  const toggleHtml = description
    ? `<button type="button" class="desc-toggle" data-action="toggle-desc">${isCollapsed ? '▸ Details' : '▾ Details'}</button>`
    : '';
  const descHtml = description && !isCollapsed
    ? `<p class="card-desc">${escapeHtml(description)}</p>`
    : '';

  return `
    <article class="${classes.join(' ')}" data-card-id="${escapeHtml(card.id)}" draggable="true">
      <button type="button" class="card-delete" data-action="delete-card" title="Delete card" aria-label="Delete card">✕</button>
      <h3 class="card-title">${escapeHtml(card.title)}</h3>
      <div class="card-meta">
        <span class="badge badge-${PRIORITY_CLASS[card.priority] ?? 'medium'}">${escapeHtml(card.priority)}</span>
        ${dueDateHtml(card, isDone)}
      </div>
      ${toggleHtml}
      ${descHtml}
    </article>`;
}

function addCardFormHtml(columnId: string): string {
  return `
    <form class="card-form" data-form="card" data-column-id="${escapeHtml(columnId)}">
      <input class="card-title-input" type="text" placeholder="Card title…" required maxlength="120" aria-label="Card title">
      <div class="card-form-row">
        <select class="card-priority-input" aria-label="Priority">
          <option>Low</option>
          <option selected>Medium</option>
          <option>High</option>
        </select>
        <input type="date" class="card-date-input" aria-label="Due date">
      </div>
      <textarea class="card-desc-input" placeholder="Description (optional)" rows="2" maxlength="500" aria-label="Description"></textarea>
      <div class="card-form-actions">
        <button type="submit" class="btn btn-primary">Save</button>
        <button type="button" class="btn btn-ghost" data-action="cancel-add-card">Cancel</button>
      </div>
    </form>`;
}

function columnHtml(
  state: BoardState,
  columnId: string,
  visibleIds: Set<string>,
  collapsed: Set<string>,
  ui: UI,
): string {
  const column = state.columns.find((c) => c.id === columnId);
  if (!column) return '';
  const cards = cardsInColumn(state, columnId);
  const visible = cards.filter((c) => visibleIds.has(c.id));
  const isEmpty = cards.length === 0;
  const showCount = visible.length === cards.length ? String(cards.length) : `${visible.length}/${cards.length}`;

  const header = ui.renamingColumn === columnId
    ? `<input class="column-rename-input" value="${escapeHtml(column.title)}" maxlength="60" aria-label="Column name">`
    : `<h2 class="column-title" data-action="rename-column" title="Double-click to rename">${escapeHtml(column.title)}</h2>`;

  const deleteButton = isEmpty
    ? `<button type="button" class="col-delete" data-action="delete-column" title="Delete column" aria-label="Delete column">🗑</button>`
    : `<button type="button" class="col-delete is-blocked" data-action="delete-column" title="Column not empty" aria-label="Delete column (blocked)">🗑</button>`;

  const cardsHtml = cards.map((c) => cardHtml(c, visibleIds.has(c.id), state.doneColumnId, collapsed)).join('');
  const placeholder = visible.length === 0 ? '<div class="empty-column">No cards</div>' : '';

  const addCardZone = ui.addingCardTo === columnId
    ? addCardFormHtml(columnId)
    : `<button type="button" class="add-card-btn" data-action="add-card">＋ Add card</button>`;

  return `
    <section class="column" data-column-id="${escapeHtml(column.id)}">
      <header class="column-header">
        ${header}
        <span class="column-count">${showCount}</span>
        ${deleteButton}
      </header>
      <div class="cards" data-drop-column="${escapeHtml(column.id)}">
        ${cardsHtml}
        ${placeholder}
      </div>
      <div class="add-card-zone">${addCardZone}</div>
    </section>`;
}

export function renderBoard(
  root: HTMLElement,
  state: BoardState,
  filters: Filters,
  ui: UI,
  collapsed: Set<string>,
): void {
  const visibleIds = visibleCardIds(state, filters);
  const columnsHtml = state.columns.map((c) => columnHtml(state, c.id, visibleIds, collapsed, ui)).join('');
  const addColumnZone = ui.addingColumn
    ? `
      <form class="add-column-form" data-form="column">
        <input class="column-name-input" type="text" placeholder="Column name…" required maxlength="40" aria-label="Column name">
        <div class="add-column-actions">
          <button type="submit" class="btn btn-primary">Create</button>
          <button type="button" class="btn btn-ghost" data-action="cancel-add-column">Cancel</button>
        </div>
      </form>`
    : `<button type="button" class="add-column-btn" data-action="add-column">＋ Add Column</button>`;

  root.innerHTML = `
    <div class="columns-track">
      ${columnsHtml}
      <div class="add-column-slot">${addColumnZone}</div>
    </div>`;
}

export function renderStats(footer: HTMLElement, state: BoardState): void {
  const stats: Stats = computeStats(state);
  footer.innerHTML = `
    <div class="stat"><span class="stat-value">${stats.total}</span><span class="stat-label">Total cards</span></div>
    <div class="stat"><span class="stat-value ${stats.overdue > 0 ? 'stat-warn' : ''}">${stats.overdue}</span><span class="stat-label">Overdue</span></div>
    <div class="stat"><span class="stat-value">${stats.done}</span><span class="stat-label">Done</span></div>
    <div class="stat"><span class="stat-value">${stats.completionRate}%</span><span class="stat-label">Completion</span></div>`;
}
