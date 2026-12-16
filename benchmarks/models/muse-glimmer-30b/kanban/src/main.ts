// Main application entry point

import { KanbanStore } from './state';
import { renderBoard, updateStats } from './renderer';
import { setupDragDrop } from './dragdrop';
import { setupFilters } from './filters';
import { setupTheme } from './theme';

const store = new KanbanStore();

// Handle custom events
window.addEventListener('add-column', ((e: CustomEvent) => {
  store.addColumn(e.detail.title);
}) as EventListener);

window.addEventListener('rename-column', ((e: CustomEvent) => {
  store.renameColumn(e.detail.columnId, e.detail.title);
}) as EventListener);

window.addEventListener('delete-column', ((e: CustomEvent) => {
  store.deleteColumn(e.detail.columnId);
}) as EventListener);

window.addEventListener('add-card', ((e: CustomEvent) => {
  store.addCard(e.detail.columnId, e.detail.cardData);
}) as EventListener);

window.addEventListener('delete-card', ((e: CustomEvent) => {
  store.deleteCard(e.detail.cardId);
}) as EventListener);

// Initialize app
function init() {
  // Render initial board
  renderBoard(store.getState());
  
  // Setup event listeners
  setupDragDrop(store);
  setupFilters(store);
  setupTheme();
  
  // Subscribe to state changes
  store.subscribe(() => {
    const state = store.getState();
    renderBoard(state);
    updateStats(state);
  });
  
  // Initial stats
  updateStats(store.getState());
}

// Wait for DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
