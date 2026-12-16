/**
 * Drag & Drop controller (native HTML5 API).
 *
 * Owns the currently dragged card and the drop indicator element so the
 * render layer stays declarative: cards are re-created on every state change
 * but the drag lifecycle survives across renders.
 */
export class DndController {
  /** Id of the card currently being dragged (null when idle). */
  cardId: string | null = null;
  /** Shared drop indicator element (re-inserted wherever needed). */
  private indicator: HTMLElement | null = null;

  constructor(
    private callbacks: {
      onDragStart(cardId: string): void;
      onDragEnd(): void;
      onDrop(columnId: string, cardId: string, index: number): void;
    },
  ) {}

  // ----- card side ---------------------------------------------------------

  onCardDragStart(cardId: string, event: DragEvent): void {
    this.cardId = cardId;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', cardId);
    }
    const dragged = (event.target as HTMLElement)?.closest?.('.card');
    dragged?.classList.add('dragging');
    this.callbacks.onDragStart(cardId);
  }

  onCardDragEnd(): void {
    document.querySelectorAll('.card.dragging').forEach((el) => el.classList.remove('dragging'));
    this.cleanup();
    this.cardId = null;
    this.callbacks.onDragEnd();
  }

  // ----- column side -------------------------------------------------------

  /** Compute the target insertion index (DOM order of ALL cards, incl. hidden). */
  private indexFromIndicator(body: HTMLElement): number {
    if (!this.indicator) return 0;
    let index = 0;
    for (const child of Array.from(body.children)) {
      if (child === this.indicator) return index;
      if (child.classList.contains('card')) index += 1;
    }
    return index;
  }

  /** Move the indicator to where the card would be dropped. */
  private moveIndicator(body: HTMLElement, clientY: number): void {
    const indicator = (this.indicator ??= this.createIndicator());
    const before = this.findBeforeElement(body, clientY);

    if (before) {
      body.insertBefore(indicator, before);
    } else {
      // Append at the very end, before the empty-note placeholder if any.
      const note = body.querySelector(':scope > .empty-note');
      if (note) body.insertBefore(indicator, note);
      else body.appendChild(indicator);
    }
  }

  private findBeforeElement(body: HTMLElement, clientY: number): Element | null {
    const cards = Array.from(body.querySelectorAll<HTMLElement>(':scope > .card:not(.hidden)'));
    for (const card of cards) {
      if (card.classList.contains('dragging')) continue;
      const rect = card.getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) return card;
    }
    return null;
  }

  private createIndicator(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'drop-indicator';
    el.setAttribute('aria-hidden', 'true');
    return el;
  }

  onColumnDragOver(event: DragEvent, body: HTMLElement, columnEl: HTMLElement): void {
    if (!this.cardId) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    columnEl.classList.add('drop-target');
    this.moveIndicator(body, event.clientY);
  }

  onColumnDrop(columnId: string, event: DragEvent, body: HTMLElement): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.cardId) return;
    const index = this.indexFromIndicator(body);
    const cardId = this.cardId;
    this.cleanup();
    this.callbacks.onDrop(columnId, cardId, index);
  }

  /** Drag leaves the column — drop the highlight when the pointer truly exits. */
  onColumnDragLeave(columnEl: HTMLElement, event: DragEvent): void {
    const related = event.relatedTarget as Node | null;
    if (related && columnEl.contains(related as Node)) return;
    columnEl.classList.remove('drop-target');
  }

  /** Reset everything (drop, dragend, external cancel). */
  cleanup(): void {
    this.indicator?.remove();
    this.indicator = null;
    document.querySelectorAll('.drop-target').forEach((el) => el.classList.remove('drop-target'));
    document.querySelectorAll('.card.dragging').forEach((el) => el.classList.remove('dragging'));
  }
}
