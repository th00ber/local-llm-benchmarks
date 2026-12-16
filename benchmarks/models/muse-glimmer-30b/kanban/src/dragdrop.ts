// Drag and drop handling

import { KanbanStore } from './state';

export function setupDragDrop(store: KanbanStore) {
  const boardEl = document.getElementById('board');
  if (!boardEl) return;
  
  let draggedCardId: string | null = null;
  let sourceColumnId: string | null = null;
  
  // Handle drag over on board
  boardEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    const cardEl = document.querySelector('.card.dragging') as HTMLElement;
    if (!cardEl) return;
    
    const afterElement = getDragAfterElement(boardEl, e.clientY);
    const container = e.target as HTMLElement;
    const cardsContainer = container.closest('.cards-container') as HTMLElement;
    
    if (cardsContainer) {
      const columnId = cardsContainer.dataset.columnId;
      if (columnId && columnId !== sourceColumnId) {
        // Highlight target column
        document.querySelectorAll('.column').forEach(col => col.classList.remove('drop-target'));
        container.closest('.column')?.classList.add('drop-target');
      }
      
      if (afterElement == null) {
        cardsContainer.appendChild(cardEl);
      } else {
        cardsContainer.insertBefore(cardEl, afterElement);
      }
    }
  });
  
  boardEl.addEventListener('dragstart', (e) => {
    const cardEl = e.target as HTMLElement;
    if (!cardEl.classList.contains('card')) return;
    
    draggedCardId = cardEl.dataset.cardId || null;
    const container = cardEl.closest('.cards-container') as HTMLElement;
    sourceColumnId = container?.dataset.columnId || null;
  });
  
  boardEl.addEventListener('drop', (e) => {
    e.preventDefault();
    if (!draggedCardId || !sourceColumnId) return;
    
    const container = (e.target as HTMLElement).closest('.cards-container') as HTMLElement;
    if (!container) return;
    
    const targetColumnId = container.dataset.columnId;
    if (!targetColumnId) return;
    
    // Get position in target column
    const cards = Array.from(container.querySelectorAll('.card'));
    const draggedEl = document.querySelector(`[data-card-id="${draggedCardId}"]`) as HTMLElement;
    const index = cards.indexOf(draggedEl);
    
    store.moveCard(draggedCardId, targetColumnId, index >= 0 ? index : undefined);
    
    // Cleanup
    document.querySelectorAll('.column').forEach(col => col.classList.remove('drop-target'));
    draggedCardId = null;
    sourceColumnId = null;
  });
  
  boardEl.addEventListener('dragend', () => {
    document.querySelectorAll('.column').forEach(col => col.classList.remove('drop-target'));
    const cardEl = document.querySelector('.card.dragging') as HTMLElement;
    if (cardEl) {
      cardEl.classList.remove('dragging');
      cardEl.style.opacity = '';
    }
    draggedCardId = null;
    sourceColumnId = null;
  });
}

function getDragAfterElement(container: HTMLElement, y: number): HTMLElement | null {
  const draggableElements = [...container.querySelectorAll('.card:not(.dragging)')];
  
  return draggableElements.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    
    if (offset < 0 && offset > closest.offset) {
      return { offset, element: child };
    } else {
      return closest;
    }
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}
