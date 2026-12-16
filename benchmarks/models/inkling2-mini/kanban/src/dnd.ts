// ============================================================
// Drag & Drop — native HTML5 drag and drop, no external libraries
// ============================================================

import type { BoardState } from './types';
import { cardsInColumn } from './store';

/** Context the drag & drop wiring needs from the app shell. */
export interface DnDContext {
  getState(): BoardState;
  getVisibleIds(): Set<string>;
  commitMove(draggedId: string, targetColumnId: string, targetIndex: number): void;
}

let draggingId: string | null = null;

function clearIndicator(board: HTMLElement): void {
  board.querySelectorAll('.drop-indicator').forEach((el) => el.remove());
}

function clearDropTargets(board: HTMLElement): void {
  board.querySelectorAll('.drop-target').forEach((el) => el.classList.remove('drop-target'));
}

function cleanup(board: HTMLElement): void {
  clearIndicator(board);
  clearDropTargets(board);
  const dragged = board.querySelector<HTMLElement>('.card.dragging');
  if (dragged) dragged.classList.remove('dragging');
  board.classList.remove('dragging-active');
}

/**
 * Insert the drop indicator into a column's card list at the right spot.
 * Also adds a pulsing drop-zone highlight to the column.
 */
function showIndicator(board: HTMLElement, cardsList: HTMLElement, clientY: number): void {
  clearIndicator(board);
  const column = cardsList.closest('.column');
  if (column) column.classList.add('drop-target');

  const visible = [...cardsList.querySelectorAll('.card:not(.hidden):not(.dragging)')] as HTMLElement[];
  let before: HTMLElement | null = null;
  for (const el of visible) {
    const rect = el.getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) {
      before = el;
      break;
    }
  }

  const indicator = document.createElement('div');
  indicator.className = 'drop-indicator';
  const placeholder = cardsList.querySelector('.empty-column');
  if (before) cardsList.insertBefore(indicator, before);
  else if (placeholder) cardsList.insertBefore(indicator, placeholder);
  else cardsList.appendChild(indicator);
}

/**
 * Compute the insertion index (in the target column's list, excluding the
 * dragged card) for the given indicator position. This stays correct even
 * when the filter hides some cards.
 */
function insertionIndex(board: HTMLElement, cardsList: HTMLElement, state: BoardState, visibleIds: Set<string>, draggedId: string): number {
  const columnId = cardsList.dataset.dropColumn!;
  const rest = cardsInColumn(state, columnId).filter((c) => c.id !== draggedId);
  const visibleRest = rest.filter((c) => visibleIds.has(c.id));
  const indicator = cardsList.querySelector('.drop-indicator');

  const visibleEls = [...cardsList.querySelectorAll('.card:not(.hidden):not(.dragging)')] as HTMLElement[];
  let visibleCount = 0;
  for (const el of visibleEls) {
    if (!indicator) break;
    const pos = el.compareDocumentPosition(indicator);
    if (pos & Node.DOCUMENT_POSITION_FOLLOWING) visibleCount++;
  }

  if (visibleCount >= visibleRest.length) return rest.length;
  const before = visibleRest[visibleCount];
  return rest.indexOf(before);
}

export function attachDragAndDrop(board: HTMLElement, ctx: DnDContext): void {
  board.addEventListener('dragstart', (e: DragEvent) => {
    const cardEl = (e.target as HTMLElement).closest<HTMLElement>('.card');
    if (!cardEl) return;
    draggingId = cardEl.dataset.cardId ?? null;
    if (!draggingId) return;
    e.dataTransfer?.setData('text/plain', draggingId);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    cardEl.classList.add('dragging');
    board.classList.add('dragging-active');
  });

  board.addEventListener('dragover', (e: DragEvent) => {
    const cardsList = (e.target as HTMLElement).closest<HTMLElement>('.cards');
    if (!cardsList || !draggingId) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    showIndicator(board, cardsList, e.clientY);
  });

  board.addEventListener('dragleave', (e: DragEvent) => {
    const cardsList = (e.target as HTMLElement).closest<HTMLElement>('.cards');
    if (!cardsList) return;
    if (!cardsList.contains(e.relatedTarget as Node)) {
      clearIndicator(board);
      cardsList.closest('.column')?.classList.remove('drop-target');
    }
  });

  board.addEventListener('drop', (e: DragEvent) => {
    const cardsList = (e.target as HTMLElement).closest<HTMLElement>('.cards');
    if (!cardsList || !draggingId) return;
    e.preventDefault();
    const columnId = cardsList.dataset.dropColumn;
    if (!columnId) return;
    const state = ctx.getState();
    const visibleIds = ctx.getVisibleIds();
    const index = insertionIndex(board, cardsList, state, visibleIds, draggingId);
    ctx.commitMove(draggingId, columnId, index);
    cleanup(board);
    draggingId = null;
  });

  board.addEventListener('dragend', () => {
    cleanup(board);
    draggingId = null;
  });
}
