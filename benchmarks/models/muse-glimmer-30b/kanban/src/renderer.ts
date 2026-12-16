// Rendering logic for Kanban board

import { KanbanState, Card, Column, Priority } from './types';
import { isOverdue, formatDate } from './utils';

let currentFilters = {
  search: '',
  priority: 'All' as Priority | 'All'
};

export function renderBoard(state: KanbanState) {
  const boardEl = document.getElementById('board');
  if (!boardEl) return;
  
  boardEl.innerHTML = '';
  
  state.columns.forEach(column => {
    const columnEl = createColumnElement(column, state.cards);
    boardEl.appendChild(columnEl);
  });
  
  // Add column button
  const addColBtn = document.createElement('button');
  addColBtn.className = 'add-column-btn';
  addColBtn.innerHTML = '＋ Add Column';
  addColBtn.onclick = () => {
    const title = prompt('Column name:');
    if (title && title.trim()) {
      window.dispatchEvent(new CustomEvent('add-column', { detail: { title: title.trim() } }));
    }
  };
  boardEl.appendChild(addColBtn);
}

function createColumnElement(column: Column, cards: Record<string, Card>): HTMLElement {
  const colEl = document.createElement('div');
  colEl.className = 'column';
  colEl.dataset.columnId = column.id;
  
  // Header
  const header = document.createElement('div');
  header.className = 'column-header';
  
  const titleEl = document.createElement('h3');
  titleEl.className = 'column-title';
  titleEl.textContent = column.title;
  titleEl.contentEditable = 'true';
  titleEl.onblur = () => {
    const newTitle = titleEl.textContent?.trim();
    if (newTitle && newTitle !== column.title) {
      window.dispatchEvent(new CustomEvent('rename-column', { 
        detail: { columnId: column.id, title: newTitle }
      }));
    }
  };
  
  const actions = document.createElement('div');
  actions.className = 'column-actions';
  
  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'delete-column-btn';
  deleteBtn.innerHTML = '🗑️';
  deleteBtn.title = 'Delete column (empty only)';
  deleteBtn.onclick = () => {
    if (column.cardIds.length === 0) {
      if (confirm(`Delete column "${column.title}"?`)) {
        window.dispatchEvent(new CustomEvent('delete-column', { detail: { columnId: column.id } }));
      }
    } else {
      alert('Cannot delete column with cards');
    }
  };
  
  actions.appendChild(deleteBtn);
  header.appendChild(titleEl);
  header.appendChild(actions);
  
  // Cards container
  const cardsContainer = document.createElement('div');
  cardsContainer.className = 'cards-container';
  cardsContainer.dataset.columnId = column.id;
  
  // Render cards
  column.cardIds.forEach(cardId => {
    const card = cards[cardId];
    if (card) {
      const shouldShow = matchesFilters(card);
      if (shouldShow) {
        const cardEl = createCardElement(card, column.title === 'Done');
        cardsContainer.appendChild(cardEl);
      }
    }
  });
  
  // Add card button
  const addCardBtn = document.createElement('button');
  addCardBtn.className = 'add-card-btn';
  addCardBtn.innerHTML = '＋ Add card';
  addCardBtn.onclick = () => showAddCardForm(column.id);
  
  colEl.appendChild(header);
  colEl.appendChild(cardsContainer);
  colEl.appendChild(addCardBtn);
  
  return colEl;
}

function matchesFilters(card: Card): boolean {
  const searchMatch = !currentFilters.search || 
    card.title.toLowerCase().includes(currentFilters.search.toLowerCase()) ||
    (card.description && card.description.toLowerCase().includes(currentFilters.search.toLowerCase()));
  
  const priorityMatch = currentFilters.priority === 'All' || card.priority === currentFilters.priority;
  
  return searchMatch && priorityMatch;
}

function createCardElement(card: Card, isDone: boolean): HTMLElement {
  const cardEl = document.createElement('div');
  cardEl.className = `card ${isDone ? 'done' : ''}`;
  cardEl.draggable = true;
  cardEl.dataset.cardId = card.id;
  
  // Drag events
  cardEl.addEventListener('dragstart', (e) => {
    e.dataTransfer?.setData('text/plain', card.id);
    cardEl.classList.add('dragging');
    setTimeout(() => cardEl.style.opacity = '0.5', 0);
  });
  
  cardEl.addEventListener('dragend', () => {
    cardEl.classList.remove('dragging');
    cardEl.style.opacity = '';
  });
  
  // Card content
  const titleEl = document.createElement('div');
  titleEl.className = 'card-title';
  titleEl.textContent = card.title;
  if (isDone) titleEl.style.textDecoration = 'line-through';
  
  const meta = document.createElement('div');
  meta.className = 'card-meta';
  
  // Priority badge
  const priorityBadge = document.createElement('span');
  priorityBadge.className = `priority-badge priority-${card.priority.toLowerCase()}`;
  priorityBadge.textContent = card.priority;
  meta.appendChild(priorityBadge);
  
  // Due date
  if (card.dueDate) {
    const dueEl = document.createElement('span');
    dueEl.className = 'due-date';
    if (isOverdue(card.dueDate)) {
      dueEl.className += ' overdue';
      dueEl.innerHTML = `⚠️ ${formatDate(card.dueDate)}`;
    } else {
      dueEl.textContent = formatDate(card.dueDate);
    }
    meta.appendChild(dueEl);
  }
  
  // Description (collapsible)
  if (card.description) {
    const descToggle = document.createElement('button');
    descToggle.className = 'desc-toggle';
    descToggle.textContent = '▼';
    descToggle.onclick = (e) => {
      e.stopPropagation();
      const descEl = cardEl.querySelector('.card-description') as HTMLElement;
      if (descEl) {
        const isHidden = descEl.style.display === 'none';
        descEl.style.display = isHidden ? 'block' : 'none';
        descToggle.textContent = isHidden ? '▼' : '▶';
      }
    };
    
    const descEl = document.createElement('div');
    descEl.className = 'card-description';
    descEl.textContent = card.description;
    
    cardEl.appendChild(descToggle);
    cardEl.appendChild(descEl);
  }
  
  // Delete button
  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'delete-card-btn';
  deleteBtn.innerHTML = '×';
  deleteBtn.title = 'Delete card';
  deleteBtn.onclick = (e) => {
    e.stopPropagation();
    if (confirm('Delete this card?')) {
      cardEl.style.opacity = '0';
      cardEl.style.transform = 'scale(0.9)';
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('delete-card', { detail: { cardId: card.id } }));
      }, 200);
    }
  };
  
  cardEl.appendChild(titleEl);
  cardEl.appendChild(meta);
  cardEl.appendChild(deleteBtn);
  
  return cardEl;
}

function showAddCardForm(columnId: string) {
  const container = document.querySelector(`[data-column-id="${columnId}"]`) as HTMLElement;
  if (!container) return;
  
  // Remove existing form
  const existingForm = container.querySelector('.add-card-form');
  if (existingForm) existingForm.remove();
  
  const form = document.createElement('div');
  form.className = 'add-card-form';
  
  form.innerHTML = `
    <input type="text" class="card-title-input" placeholder="Card title *" required />
    <select class="priority-select">
      <option value="Low">Low</option>
      <option value="Medium" selected>Medium</option>
      <option value="High">High</option>
    </select>
    <input type="date" class="due-date-input" />
    <textarea class="description-input" placeholder="Description (optional)"></textarea>
    <div class="form-actions">
      <button class="save-btn">Save</button>
      <button class="cancel-btn">Cancel</button>
    </div>
  `;
  
  const titleInput = form.querySelector('.card-title-input') as HTMLInputElement;
  const prioritySelect = form.querySelector('.priority-select') as HTMLSelectElement;
  const dueDateInput = form.querySelector('.due-date-input') as HTMLInputElement;
  const descInput = form.querySelector('.description-input') as HTMLTextAreaElement;
  
  form.querySelector('.save-btn')?.addEventListener('click', () => {
    if (!titleInput.value.trim()) {
      alert('Title is required');
      return;
    }
    
    window.dispatchEvent(new CustomEvent('add-card', {
      detail: {
        columnId,
        cardData: {
          title: titleInput.value.trim(),
          priority: prioritySelect.value as Priority,
          dueDate: dueDateInput.value || undefined,
          description: descInput.value.trim() || undefined
        }
      }
    }));
  });
  
  form.querySelector('.cancel-btn')?.addEventListener('click', () => {
    form.remove();
  });
  
  titleInput.focus();
  container.appendChild(form);
}

export function updateFilters(filters: { search: string; priority: Priority | 'All' }) {
  currentFilters = filters;
  // Re-render will be triggered by store subscription
}

export function updateStats(state: KanbanState) {
  const totalCards = Object.keys(state.cards).length;
  const overdueCards = Object.values(state.cards).filter(c => isOverdue(c.dueDate)).length;
  const doneColumn = state.columns.find(c => c.title === 'Done');
  const doneCount = doneColumn ? doneColumn.cardIds.length : 0;
  const completionRate = totalCards > 0 ? Math.round((doneCount / totalCards) * 100) : 0;
  
  const statTotal = document.getElementById('stat-total');
  const statOverdue = document.getElementById('stat-overdue');
  const statDone = document.getElementById('stat-done');
  const statRate = document.getElementById('stat-rate');
  
  if (statTotal) statTotal.textContent = totalCards.toString();
  if (statOverdue) statOverdue.textContent = overdueCards.toString();
  if (statDone) statDone.textContent = doneCount.toString();
  if (statRate) statRate.textContent = `${completionRate}%`;
}
