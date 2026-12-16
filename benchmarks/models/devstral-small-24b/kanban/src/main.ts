// State Management
interface Card {
  id: string;
  title: string;
  description?: string;
  priority: 'low' | 'medium' | 'high';
  dueDate?: string;
}

interface Column {
  id: string;
  title: string;
  cardIds: string[];
}

interface KanbanState {
  columns: Column[];
  cards: Record<string, Card>;
}

class KanbanBoard {
  private state: KanbanState = {
    columns: [],
    cards: {}
  };
  private searchQuery = '';
  private priorityFilter = 'all';
  private isDarkTheme = true;

  constructor() {
    this.initializeBoard();
    this.setupEventListeners();
    this.loadState();
    this.render();
  }

  private initializeBoard(): void {
    // Initialize with default columns
    const defaultColumns = [
      { id: '1', title: 'Backlog' },
      { id: '2', title: 'To Do' },
      { id: '3', title: 'In Progress' },
      { id: '4', title: 'Done' }
    ];

    this.state.columns = defaultColumns.map(col => ({
      ...col,
      cardIds: []
    }));

    // Add some example cards if no saved state exists
    if (Object.keys(this.state.cards).length === 0) {
      const exampleCards = [
        { id: '1', title: 'Research new technologies', priority: 'medium' },
        { id: '2', title: 'Implement authentication', priority: 'high', dueDate: '2024-12-15' },
        { id: '3', title: 'Write documentation', priority: 'low' },
        { id: '4', title: 'Fix critical bug', priority: 'high', dueDate: '2024-11-30' }
      ];

      exampleCards.forEach(card => {
        this.state.cards[card.id] = card;
        if (exampleCards.indexOf(card) < 2) {
          this.state.columns[0].cardIds.push(card.id); // Backlog
        } else {
          this.state.columns[1].cardIds.push(card.id); // To Do
        }
      });
    }
  }

  private setupEventListeners(): void {
    document.getElementById('searchBar')?.addEventListener('input', (e: Event) => {
      this.searchQuery = (e.target as HTMLInputElement).value.toLowerCase();
      this.render();
    });

    document.getElementById('priorityFilter')?.addEventListener('change', (e: Event) => {
      this.priorityFilter = (e.target as HTMLSelectElement).value;
      this.render();
    });

    document.getElementById('themeToggle')?.addEventListener('click', () => {
      this.toggleTheme();
    });
  }

  private toggleTheme(): void {
    this.isDarkTheme = !this.isDarkTheme;
    document.body.classList.toggle('light-theme', !this.isDarkTheme);
    const toggleBtn = document.getElementById('themeToggle');
    if (toggleBtn) {
      toggleBtn.textContent = this.isDarkTheme ? '🌙 Dark Theme' : '☀️ Light Theme';
    }
  }

  private render(): void {
    const columnsContainer = document.getElementById('columnsContainer');
    if (!columnsContainer) return;

    columnsContainer.innerHTML = '';

    // Filter cards based on search and priority
    const filteredCards = this.filterCards();

    this.state.columns.forEach(column => {
      const columnEl = document.createElement('div');
      columnEl.className = 'column';
      columnEl.dataset.columnId = column.id;

      // Column header
      const header = document.createElement('div');
      header.className = 'column-header';

      const titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.value = column.title;
      titleInput.className = 'column-title';
      titleInput.dataset.columnId = column.id;
      titleInput.addEventListener('blur', this.handleColumnRename.bind(this));
      titleInput.addEventListener('keydown', (e: KeyboardEvent) => {
        if (e.key === 'Enter') {
          titleInput.blur();
        }
      });

      const actions = document.createElement('div');
      actions.className = 'column-actions';

      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'delete-column-btn';
      deleteBtn.innerHTML = '🗑️';
      deleteBtn.dataset.columnId = column.id;
      deleteBtn.addEventListener('click', (e: Event) => {
        e.stopPropagation();
        this.deleteColumn(column.id);
      });

      actions.appendChild(deleteBtn);
      header.appendChild(titleInput);
      header.appendChild(actions);

      // Card list
      const cardList = document.createElement('div');
      cardList.className = 'card-list';

      // Filter cards for this column
      const columnCards = filteredCards.filter(card => 
        column.cardIds.includes(card.id)
      );

      columnCards.forEach(cardId => {
        const card = this.state.cards[cardId];
        if (!card) return;

        const cardEl = document.createElement('div');
        cardEl.className = 'card';
        cardEl.dataset.cardId = card.id;
        cardEl.draggable = true;

        // Check if card is in Done column
        if (column.id === '4') {
          cardEl.classList.add('done-card');
        }

        // Delete button
        const deleteCardBtn = document.createElement('button');
        deleteCardBtn.className = 'delete-card-btn';
        deleteCardBtn.innerHTML = '🗑️';
        deleteCardBtn.dataset.cardId = card.id;
        deleteCardBtn.addEventListener('click', (e: Event) => {
          e.stopPropagation();
          this.deleteCard(card.id);
        });

        // Card content
        const cardContent = document.createElement('div');
        cardContent.className = 'card-content';

        const titleEl = document.createElement('h3');
        titleEl.className = 'card-title';
        titleEl.textContent = card.title;

        const metaEl = document.createElement('div');
        metaEl.className = 'card-meta';

        const priorityBadge = document.createElement('span');
        priorityBadge.className = `priority-badge priority-${card.priority}`;
        priorityBadge.textContent = card.priority.charAt(0).toUpperCase() + card.priority.slice(1);

        let dueDateText = '';
        if (card.dueDate) {
          const dueDate = new Date(card.dueDate);
          const today = new Date();
          today.setHours(0, 0, 0, 0);

          dueDateText = dueDate.toLocaleDateString();
          
          if (dueDate < today) {
            metaEl.classList.add('overdue');
            dueDateText = '⚠️ ' + dueDateText;
          }
        }

        const dueDateEl = document.createElement('span');
        dueDateEl.className = 'due-date';
        if (card.dueDate) {
          dueDateEl.textContent = dueDateText;
        }

        metaEl.appendChild(priorityBadge);
        if (card.dueDate) {
          metaEl.appendChild(dueDateEl);
        }

        if (card.description) {
          const descriptionEl = document.createElement('p');
          descriptionEl.className = 'card-description';
          descriptionEl.textContent = card.description;
          cardContent.appendChild(descriptionEl);
        }

        cardContent.appendChild(titleEl);
        cardContent.appendChild(metaEl);

        cardEl.appendChild(deleteCardBtn);
        cardEl.appendChild(cardContent);

        // Drag and drop events
        cardEl.addEventListener('dragstart', this.handleDragStart.bind(this));
        cardEl.addEventListener('dragover', (e: Event) => {
          e.preventDefault();
          const target = e.target as HTMLElement;
          if (target.classList.contains('card')) {
            target.classList.add('drag-over');
          }
        });
        cardEl.addEventListener('dragleave', (e: Event) => {
          const target = e.target as HTMLElement;
          if (target.classList.contains('card')) {
            target.classList.remove('drag-over');
          }
        });
        cardEl.addEventListener('drop', this.handleDrop.bind(this));

        cardList.appendChild(cardEl);
      });

      // Add card button
      const addCardBtn = document.createElement('button');
      addCardBtn.className = 'add-card-btn';
      addCardBtn.textContent = '＋ Add Card';
      addCardBtn.dataset.columnId = column.id;
      addCardBtn.addEventListener('click', () => {
        this.showAddCardForm(column.id);
      });

      columnEl.appendChild(header);
      columnEl.appendChild(cardList);
      columnEl.appendChild(addCardBtn);
      columnsContainer.appendChild(columnEl);
    });

    // Add column button
    const addColumnBtn = document.createElement('button');
    addColumnBtn.className = 'add-column-btn';
    addColumnBtn.textContent = '＋ Add Column';
    addColumnBtn.addEventListener('click', () => {
      this.showAddColumnForm();
    });

    columnsContainer.appendChild(addColumnBtn);

    // Update statistics
    this.updateStatistics();
  }

  private filterCards(): Card[] {
    return Object.values(this.state.cards).filter(card => {
      // Search filter
      if (this.searchQuery && 
          !card.title.toLowerCase().includes(this.searchQuery) &&
          !(card.description && card.description.toLowerCase().includes(this.searchQuery))) {
        return false;
      }

      // Priority filter
      if (this.priorityFilter !== 'all' && 
          this.priorityFilter !== card.priority) {
        return false;
      }

      return true;
    });
  }

  private updateStatistics(): void {
    const totalCards = Object.keys(this.state.cards).length;
    let overdueCards = 0;
    let doneCards = 0;

    Object.values(this.state.cards).forEach(card => {
      if (card.dueDate) {
        const dueDate = new Date(card.dueDate);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (dueDate < today) {
          overdueCards++;
        }
      }
    });

    // Count cards in Done column
    const doneColumn = this.state.columns.find(col => col.title === 'Done');
    if (doneColumn) {
      doneCards = doneColumn.cardIds.length;
    }

    const completionRate = totalCards > 0 ? Math.round((doneCards / totalCards) * 100) : 0;

    document.getElementById('totalCards')!.textContent = totalCards.toString();
    document.getElementById('overdueCards')!.textContent = overdueCards.toString();
    document.getElementById('doneCards')!.textContent = doneCards.toString();
    document.getElementById('completionRate')!.textContent = `${completionRate}%`;
  }

  private showAddCardForm(columnId: string): void {
    const columnEl = document.querySelector(`[data-column-id="${columnId}"]`) as HTMLElement;
    if (!columnEl) return;

    // Create form container
    const formContainer = document.createElement('div');
    formContainer.className = 'add-card-form';

    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.placeholder = 'Card Title';
    titleInput.required = true;

    const prioritySelect = document.createElement('select');
    prioritySelect.innerHTML = `
      <option value="low">Low Priority</option>
      <option value="medium" selected>Medium Priority</option>
      <option value="high">High Priority</option>
    `;

    const dueDateInput = document.createElement('input');
    dueDateInput.type = 'date';
    dueDateInput.min = new Date().toISOString().split('T')[0];

    const descriptionTextarea = document.createElement('textarea');
    descriptionTextarea.placeholder = 'Description (optional)';

    const saveBtn = document.createElement('button');
    saveBtn.className = 'btn btn-primary';
    saveBtn.textContent = 'Save';

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.textContent = 'Cancel';

    formContainer.appendChild(titleInput);
    formContainer.appendChild(prioritySelect);
    formContainer.appendChild(dueDateInput);
    formContainer.appendChild(descriptionTextarea);
    formContainer.appendChild(saveBtn);
    formContainer.appendChild(cancelBtn);

    // Insert form before the add card button
    const addCardBtn = columnEl.querySelector('.add-card-btn');
    if (addCardBtn) {
      columnEl.insertBefore(formContainer, addCardBtn);
    }

    saveBtn.addEventListener('click', () => {
      this.createCard(columnId, titleInput.value, prioritySelect.value as 'low' | 'medium' | 'high', 
                     dueDateInput.value || undefined, descriptionTextarea.value || undefined);
      formContainer.remove();
    });

    cancelBtn.addEventListener('click', () => {
      formContainer.remove();
    });
  }

  private showAddColumnForm(): void {
    const columnsContainer = document.getElementById('columnsContainer');
    if (!columnsContainer) return;

    // Create form container
    const formContainer = document.createElement('div');
    formContainer.className = 'add-card-form';
    formContainer.style.width = '320px';

    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.placeholder = 'Column Title';
    titleInput.required = true;

    const saveBtn = document.createElement('button');
    saveBtn.className = 'btn btn-primary';
    saveBtn.textContent = 'Save';

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.textContent = 'Cancel';

    formContainer.appendChild(titleInput);
    formContainer.appendChild(saveBtn);
    formContainer.appendChild(cancelBtn);

    columnsContainer.insertBefore(formContainer, columnsContainer.lastChild);

    saveBtn.addEventListener('click', () => {
      this.createColumn(titleInput.value);
      formContainer.remove();
    });

    cancelBtn.addEventListener('click', () => {
      formContainer.remove();
    });
  }

  private createCard(columnId: string, title: string, priority: 'low' | 'medium' | 'high', 
                     dueDate?: string, description?: string): void {
    const cardId = Date.now().toString();
    const newCard: Card = {
      id: cardId,
      title,
      priority,
      ...(description && { description }),
      ...(dueDate && { dueDate })
    };

    this.state.cards[cardId] = newCard;

    const column = this.state.columns.find(col => col.id === columnId);
    if (column) {
      column.cardIds.push(cardId);
    }

    this.saveState();
    this.render();
  }

  private createColumn(title: string): void {
    const columnId = Date.now().toString();
    const newColumn: Column = {
      id: columnId,
      title,
      cardIds: []
    };

    this.state.columns.push(newColumn);
    this.saveState();
    this.render();
  }

  private deleteCard(cardId: string): void {
    // Remove card from all columns
    this.state.columns.forEach(column => {
      column.cardIds = column.cardIds.filter(id => id !== cardId);
    });

    // Delete the card
    delete this.state.cards[cardId];

    this.saveState();
    this.render();
  }

  private deleteColumn(columnId: string): void {
    const column = this.state.columns.find(col => col.id === columnId);
    if (!column || (column.cardIds && column.cardIds.length > 0)) {
      return; // Cannot delete non-empty column
    }

    this.state.columns = this.state.columns.filter(col => col.id !== columnId);
    this.saveState();
    this.render();
  }

  private handleColumnRename(e: Event): void {
    const input = e.target as HTMLInputElement;
    const columnId = input.dataset.columnId;
    if (!columnId) return;

    const column = this.state.columns.find(col => col.id === columnId);
    if (column && input.value.trim()) {
      column.title = input.value.trim();
      this.saveState();
    }
  }

  private handleDragStart(e: Event): void {
    const cardEl = e.target as HTMLElement;
    const cardId = cardEl.dataset.cardId;
    if (!cardId) return;

    e.dataTransfer?.setData('text/plain', cardId);
    cardEl.classList.add('dragging');
  }

  private handleDrop(e: Event): void {
    e.preventDefault();
    const target = e.target as HTMLElement;
    
    // Remove drag-over class from cards
    document.querySelectorAll('.card.drag-over').forEach(el => {
      el.classList.remove('drag-over');
    });

    const cardId = e.dataTransfer?.getData('text/plain');
    if (!cardId) return;

    // Find the target column
    let targetColumnId: string | null = null;
    let insertBeforeCardId: string | null = null;

    if (target.classList.contains('column')) {
      targetColumnId = target.dataset.columnId;
    } else if (target.classList.contains('card')) {
      targetColumnId = target.closest('[data-column-id]')?.dataset.columnId;
      insertBeforeCardId = target.dataset.cardId;
    }

    if (!targetColumnId) return;

    // Find the source column and card
    let sourceColumnId: string | null = null;
    Object.values(this.state.columns).forEach(column => {
      if (column.cardIds.includes(cardId)) {
        sourceColumnId = column.id;
      }
    });

    if (!sourceColumnId) return;

    // Move the card
    const sourceColumn = this.state.columns.find(col => col.id === sourceColumnId);
    const targetColumn = this.state.columns.find(col => col.id === targetColumnId);

    if (sourceColumn && targetColumn) {
      // Remove from source column
      sourceColumn.cardIds = sourceColumn.cardIds.filter(id => id !== cardId);

      // Add to target column at the right position
      const insertIndex = insertBeforeCardId 
        ? targetColumn.cardIds.findIndex(id => id === insertBeforeCardId)
        : targetColumn.cardIds.length;

      targetColumn.cardIds.splice(insertIndex, 0, cardId);

      this.saveState();
      this.render();
    }
  }

  private saveState(): void {
    localStorage.setItem('kanbanState', JSON.stringify(this.state));
  }

  private loadState(): void {
    const savedState = localStorage.getItem('kanbanState');
    if (savedState) {
      try {
        this.state = JSON.parse(savedState);
      } catch (e) {
        console.error('Failed to parse saved state', e);
      }
    }
  }
}

// Initialize the app when DOM is loaded
window.addEventListener('DOMContentLoaded', () => {
  new KanbanBoard();
});
