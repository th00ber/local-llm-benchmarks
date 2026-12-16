/**
 * Rendering layer — builds the board DOM from the current state.
 *
 * The board is re-rendered from scratch on every state change (simple and
 * predictable). Interactive inputs (search, forms) are guarded so their
 * values are not lost mid-typing: form values live in UiState.pending* and
 * are re-applied after each render.
 */
import {
  PRIORITIES,
  filterCards,
  isDoneColumn,
  isOverdue,
  todayISO,
} from './board';
import type { DndController } from './dnd';
import type { BoardStats, BoardState, Card, Column, Priority } from './types';

/** UI-only state kept outside the persisted BoardState. */
export interface UiState {
  query: string;
  priority: Priority | 'All';
  openFormColumnId: string | null;
  pendingCard: { title: string; description: string; priority: Priority; dueDate: string };
  renamingColumnId: string | null;
  pendingRename: string;
  addingColumn: boolean;
  pendingNewColumn: string;
  /** Cards whose description <details> is open (survives re-renders). */
  openDescriptions: Set<string>;
}

/** Callbacks invoked by the UI layer when the user interacts with the board. */
export interface BoardCallbacks {
  onStartRename(columnId: string): void;
  onRenameInput(value: string): void;
  onRenameSubmit(columnId: string, title: string): void;
  onRenameCancel(): void;
  onDeleteColumn(columnId: string): void;
  onStartAddColumn(): void;
  onNewColumnInput(value: string): void;
  onAddColumnSubmit(title: string): void;
  onAddColumnCancel(): void;
  onStartAddCard(columnId: string): void;
  onCardFormInput(patch: Partial<{ title: string; description: string; priority: Priority; dueDate: string }>): void;
  onSaveCard(columnId: string): void;
  onCancelAddCard(): void;
  onDeleteCard(cardId: string, el: HTMLElement): void;
  onToggleDescription(cardId: string, open: boolean): void;
  onDragStart(cardId: string): void;
  onDragEnd(): void;
}

// ---------------------------------------------------------------------------
// DOM helpers (user content always inserted via textContent)
// ---------------------------------------------------------------------------

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: {
    className?: string;
    text?: string;
    attrs?: Record<string, string>;
    children?: Array<Node | string>;
  } = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  for (const [key, value] of Object.entries(options.attrs ?? {})) {
    node.setAttribute(key, value);
  }
  for (const child of options.children ?? []) {
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${m}/${d}/${y}`;
}

function cardDueLabel(card: Card, today: string): { text: string; overdue: boolean } | null {
  if (!card.dueDate) return null;
  const overdue = isOverdue(card, today);
  return { text: `${overdue ? '⚠️ ' : ''}📅 ${formatDate(card.dueDate)}`, overdue };
}

// ---------------------------------------------------------------------------
// Card rendering
// ---------------------------------------------------------------------------

function renderCard(
  card: Card,
  column: Column,
  visible: boolean,
  ui: UiState,
  callbacks: BoardCallbacks,
  dnd: DndController,
  today: string,
): HTMLElement {
  const due = cardDueLabel(card, today);
  const cardEl = el('article', { className: `card priority-${card.priority.toLowerCase()}` });
  cardEl.dataset.cardId = card.id;
  cardEl.draggable = visible;
  if (!visible) cardEl.classList.add('hidden');

  // Head row: title + delete button
  const main = el('div', { className: 'card-main' });
  const title = el('h3', { className: 'card-title', text: card.title });
  main.appendChild(title);

  const deleteBtn = el('button', {
    className: 'card-delete-btn',
    text: '🗑',
    attrs: { type: 'button', 'aria-label': `Delete card ${card.title}`, title: 'Delete card' },
  });
  deleteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    cardEl.classList.add('removing');
    window.setTimeout(() => callbacks.onDeleteCard(card.id, cardEl), 220);
  });

  const head = el('div', { className: 'card-head' });
  head.appendChild(main);
  head.appendChild(deleteBtn);
  cardEl.appendChild(head);

  // Collapsible description
  if (card.description) {
    const details = el('details', { className: 'card-desc' });
    if (ui.openDescriptions.has(card.id)) details.setAttribute('open', '');
    const summary = el('summary', { text: 'Details' });
    const body = el('p', { text: card.description });
    details.appendChild(summary);
    details.appendChild(body);
    details.addEventListener('toggle', () => {
      callbacks.onToggleDescription(card.id, details.open);
    });
    cardEl.appendChild(details);
  }

  // Footer: badge + due date
  const meta = el('div', { className: 'card-meta' });
  const badge = el('span', { className: `badge ${card.priority}`, text: card.priority });
  meta.appendChild(badge);
  if (due) {
    meta.appendChild(el('span', { className: `due-date ${due.overdue ? 'overdue' : ''}`.trim(), text: due.text }));
  }
  cardEl.appendChild(meta);

  if (isDoneColumn(column)) cardEl.classList.add('done');

  // Drag & drop wiring
  cardEl.addEventListener('dragstart', (e) => {
    if ((e.target as HTMLElement).closest('.card-delete-btn, summary, input, select, textarea')) {
      e.preventDefault();
      return;
    }
    dnd.onCardDragStart(card.id, e);
  });
  cardEl.addEventListener('dragend', () => {
    dnd.onCardDragEnd();
    callbacks.onDragEnd();
  });

  return cardEl;
}

// ---------------------------------------------------------------------------
// Column rendering
// ---------------------------------------------------------------------------

function renderColumn(
  column: Column,
  ui: UiState,
  callbacks: BoardCallbacks,
  dnd: DndController,
  today: string,
): HTMLElement {
  const isDone = isDoneColumn(column);
  const visible = filterCards(column.cards, ui.query, ui.priority);
  const columnEl = el('section', { className: `column ${isDone ? 'is-done' : ''}` });
  columnEl.dataset.columnId = column.id;

  // ---- Header -------------------------------------------------------------
  const header = el('div', { className: 'column-header' });

  if (ui.renamingColumnId === column.id) {
    const input = el('input', {
      className: 'text-input column-rename-input',
      attrs: { type: 'text', value: ui.pendingRename, 'aria-label': 'Rename column' },
    }) as HTMLInputElement;
    input.value = ui.pendingRename;
    let submitted = false;
    const commit = () => {
      if (submitted) return;
      submitted = true;
      callbacks.onRenameSubmit(column.id, input.value);
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        submitted = true;
        callbacks.onRenameCancel();
      }
    });
    input.addEventListener('blur', commit);
    input.addEventListener('input', () => callbacks.onRenameInput(input.value));
    header.appendChild(input);

    // Defer focus until after the input is in the DOM; store a one-shot focuser.
    requestAnimationFrame(() => {
      input.focus();
      input.select();
    });
  } else {
    const title = el('span', { className: 'column-title', text: column.title });
    title.title = 'Double-click to rename';
    title.addEventListener('dblclick', () => callbacks.onStartRename(column.id));
    header.appendChild(title);
  }

  const count = el('span', { className: 'column-count', text: String(column.cards.length) });
  header.appendChild(count);

  const actions = el('div', { className: 'column-actions' });
  const deleteBtn = el('button', {
    className: 'column-delete-btn',
    text: '🗑',
    attrs: {
      type: 'button',
      'aria-label': `Delete column ${column.title}`,
      title: column.cards.length > 0 ? 'Column is not empty' : 'Delete column',
    },
  });
  if (column.cards.length > 0) deleteBtn.setAttribute('disabled', '');
  deleteBtn.addEventListener('click', () => callbacks.onDeleteColumn(column.id));
  actions.appendChild(deleteBtn);
  header.appendChild(actions);
  columnEl.appendChild(header);

  // ---- Body ---------------------------------------------------------------
  const body = el('div', { className: 'column-body' });
  body.dataset.columnId = column.id;

  for (const card of column.cards) {
    const isVisible = visible.some((v) => v.id === card.id);
    body.appendChild(renderCard(card, column, isVisible, ui, callbacks, dnd, today));
  }

  if (visible.length === 0 && column.cards.length > 0) {
    body.appendChild(el('div', { className: 'empty-note', text: 'No cards match the filter' }));
  } else if (column.cards.length === 0) {
    body.appendChild(el('div', { className: 'empty-note', text: 'No cards yet' }));
  }

  // ---- Drag & drop wiring (target column) ----------------------------------
  columnEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    dnd.onColumnDragOver(e, body, columnEl);
  });
  columnEl.addEventListener('dragleave', (e) => dnd.onColumnDragLeave(columnEl, e));
  columnEl.addEventListener('drop', (e) => {
    dnd.onColumnDrop(column.id, e, body);
  });

  columnEl.appendChild(body);

  // ---- Footer --------------------------------------------------------------
  const footer = el('div', { className: 'column-footer' });
  if (ui.openFormColumnId === column.id) {
    footer.appendChild(renderCardForm(column.id, ui, callbacks, today));
  } else {
    const addBtn = el('button', { className: 'add-card-btn', text: '＋ Add card' });
    addBtn.addEventListener('click', () => callbacks.onStartAddCard(column.id));
    footer.appendChild(addBtn);
  }
  columnEl.appendChild(footer);

  return columnEl;
}

// ---------------------------------------------------------------------------
// Inline add-card form
// ---------------------------------------------------------------------------

function renderCardForm(columnId: string, ui: UiState, callbacks: BoardCallbacks, today: string): HTMLElement {
  void today;
  const form = el('form', { className: 'add-card-form', attrs: { 'aria-label': 'Add card' } });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    callbacks.onSaveCard(columnId);
  });

  const titleInput = el('input', {
    className: 'title-input',
    attrs: { type: 'text', placeholder: 'Card title…', value: ui.pendingCard.title, 'aria-label': 'Card title', maxlength: '200' },
  }) as HTMLInputElement;
  titleInput.value = ui.pendingCard.title;
  titleInput.addEventListener('input', () => callbacks.onCardFormInput({ title: titleInput.value }));
  form.appendChild(titleInput);

  const row = el('div', { className: 'form-row' });

  const prioritySelect = el('select', { attrs: { 'aria-label': 'Priority' } }) as HTMLSelectElement;
  for (const p of PRIORITIES) {
    const opt = el('option', { text: p }) as HTMLOptionElement;
    opt.value = p;
    if (p === ui.pendingCard.priority) opt.selected = true;
    prioritySelect.appendChild(opt);
  }
  prioritySelect.value = ui.pendingCard.priority;
  prioritySelect.addEventListener('change', () => callbacks.onCardFormInput({ priority: prioritySelect.value as Priority }));
  row.appendChild(prioritySelect);

  const dateInput = el('input', {
    attrs: { type: 'date', 'aria-label': 'Due date', value: ui.pendingCard.dueDate },
  }) as HTMLInputElement;
  dateInput.value = ui.pendingCard.dueDate;
  dateInput.addEventListener('input', () => callbacks.onCardFormInput({ dueDate: dateInput.value }));
  row.appendChild(dateInput);
  form.appendChild(row);

  const desc = el('textarea', {
    attrs: { placeholder: 'Description (optional)…', 'aria-label': 'Description', rows: '2' },
  }) as HTMLTextAreaElement;
  desc.value = ui.pendingCard.description;
  desc.addEventListener('input', () => callbacks.onCardFormInput({ description: desc.value }));
  form.appendChild(desc);

  const actions = el('div', { className: 'form-actions' });
  const save = el('button', { className: 'btn btn-primary', text: 'Save' }) as HTMLButtonElement;
  save.type = 'submit';
  const cancel = el('button', { className: 'btn btn-ghost', text: 'Cancel' }) as HTMLButtonElement;
  cancel.type = 'button';
  cancel.addEventListener('click', () => callbacks.onCancelAddCard());
  actions.appendChild(save);
  actions.appendChild(cancel);
  form.appendChild(actions);

  // Focus the title input after mount.
  requestAnimationFrame(() => {
    titleInput.focus();
    titleInput.setSelectionRange(titleInput.value.length, titleInput.value.length);
  });

  return form;
}

// ---------------------------------------------------------------------------
// Add-column area
// ---------------------------------------------------------------------------

function renderAddColumn(ui: UiState, callbacks: BoardCallbacks): HTMLElement {
  const wrap = el('div', { className: 'add-column-wrap' });

  if (ui.addingColumn) {
    const form = el('form', { className: 'add-column-form', attrs: { 'aria-label': 'Add column' } });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      callbacks.onAddColumnSubmit(ui.pendingNewColumn);
    });
    const input = el('input', {
      className: 'text-input',
      attrs: { type: 'text', placeholder: 'Column name…', 'aria-label': 'Column name', maxlength: '60' },
    }) as HTMLInputElement;
    input.value = ui.pendingNewColumn;
    input.addEventListener('input', () => callbacks.onNewColumnInput(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        callbacks.onAddColumnCancel();
      }
    });
    input.addEventListener('blur', () => callbacks.onAddColumnSubmit(input.value));

    const actions = el('div', { className: 'form-actions' });
    const add = el('button', { className: 'btn btn-primary', text: 'Add' }) as HTMLButtonElement;
    add.type = 'submit';
    const cancel = el('button', { className: 'btn btn-ghost', text: 'Cancel' }) as HTMLButtonElement;
    cancel.type = 'button';
    // Keep focus on the input so its blur-commit doesn't fire before Cancel.
    cancel.addEventListener('pointerdown', (e) => e.preventDefault());
    cancel.addEventListener('click', () => callbacks.onAddColumnCancel());
    actions.appendChild(add);
    actions.appendChild(cancel);

    form.appendChild(input);
    form.appendChild(actions);

    requestAnimationFrame(() => input.focus());
    wrap.appendChild(form);
    return wrap;
  }

  const button = el('button', { className: 'add-column-btn' }) as HTMLButtonElement;
  button.type = 'button';
  button.title = 'Add a new column';
  const plus = el('span', { className: 'plus', text: '＋' });
  button.appendChild(plus);
  button.appendChild(el('span', { text: 'Add Column' }));
  button.addEventListener('click', () => callbacks.onStartAddColumn());
  wrap.appendChild(button);
  return wrap;
}

// ---------------------------------------------------------------------------
// Public render functions
// ---------------------------------------------------------------------------

export function renderBoard(
  root: HTMLElement,
  state: BoardState,
  ui: UiState,
  callbacks: BoardCallbacks,
  dnd: DndController,
): void {
  const today = todayISO();
  root.innerHTML = '';

  for (const column of state.columns) {
    root.appendChild(renderColumn(column, ui, callbacks, dnd, today));
  }
  root.appendChild(renderAddColumn(ui, callbacks));
}

export function renderStats(elBar: HTMLElement, stats: BoardStats): void {
  const items: Array<{ dot: string; label: string; value: string }> = [
    { dot: '', label: 'Total', value: String(stats.total) },
    { dot: 'overdue', label: 'Overdue', value: String(stats.overdue) },
    { dot: 'done', label: 'Done', value: String(stats.done) },
    { dot: 'rate', label: 'Completion', value: `${stats.completionRate}%` },
  ];
  elBar.innerHTML = '';
  for (const item of items) {
    const wrapper = el('div', { className: 'stats-item' });
    wrapper.appendChild(el('span', { className: `dot ${item.dot}`.trim() }));
    wrapper.appendChild(el('span', { text: `${item.label}:` }));
    wrapper.appendChild(el('strong', { text: item.value }));
    elBar.appendChild(wrapper);
  }
}

