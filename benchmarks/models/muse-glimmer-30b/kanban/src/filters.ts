// Filters and search handling

import { KanbanStore } from './state';
import { updateFilters } from './renderer';

export function setupFilters(store: KanbanStore) {
  const searchInput = document.getElementById('search') as HTMLInputElement;
  const prioritySelect = document.getElementById('priority-filter') as HTMLSelectElement;
  
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const search = (e.target as HTMLInputElement).value;
      updateFilters({
        search,
        priority: prioritySelect.value as any
      });
      // Trigger re-render
      window.dispatchEvent(new CustomEvent('filters-changed'));
    });
  }
  
  if (prioritySelect) {
    prioritySelect.addEventListener('change', (e) => {
      const priority = (e.target as HTMLSelectElement).value;
      updateFilters({
        search: searchInput?.value || '',
        priority: priority as any
      });
      window.dispatchEvent(new CustomEvent('filters-changed'));
    });
  }
  
  // Listen for filter changes to re-render
  window.addEventListener('filters-changed', () => {
    // Re-render with current filters
    import('./renderer').then(({ renderBoard }) => {
      const state = store.getState();
      renderBoard(state);
    });
  });
}
