interface Card {
    id: string;
    title: string;
    description?: string;
    priority: 'Low' | 'Medium' | 'High';
    dueDate: string;
    columnId: string;
}

interface Column {
    id: string;
    title: string;
}

interface BoardState {
    columns: Column[];
    cards: Card[];
    theme: 'dark' | 'light';
}

class KanbanBoard {
    private state: BoardState;
    private boardElement: HTMLElement;
    private searchInput: HTMLInputElement;
    private priorityFilter: HTMLSelectElement;
    private themeToggle: HTMLButtonElement;

    constructor() {
        this.boardElement = document.getElementById('board')!;
        this.searchInput = document.getElementById('search-bar') as HTMLInputElement;
        this.priorityFilter = document.getElementById('priority-filter') as HTMLSelectElement;
        this.themeToggle = document.getElementById('theme-toggle')!;

        this.state = this.loadState();
        this.init();
    }

    private init() {
        this.setupEventListeners();
        this.applyTheme();
        this.render();
    }

    private loadState(): BoardState {
        const saved = localStorage.getItem('kanban-state');
        if (saved) {
            return JSON.parse(saved);
        }
        return {
            columns: [
                { id: 'col-1', title: 'Backlog' },
                { id: 'col-2', title: 'To Do' },
                { id: 'col-3', title: 'In Progress' },
                { id: 'col-4', title: 'Done' },
            ],
            cards: [
                { id: 'card-1', title: 'Setup Project', description: 'Initialize git and npm', priority: 'High', dueDate: '2023-01-01', columnId: 'col-4' },
                { id: 'card-2', title: 'Implement Drag & Drop', description: 'Use native HTML5 API', priority: 'Medium', dueDate: '2025-12-31', columnId: 'col-3' },
                { id: 'card-3', title: 'Add Theme Toggle', description: 'Dark and Light mode', priority: 'Low', dueDate: '2025-06-01', columnId: 'col-2' },
                { id: 'card-4', title: 'Write Tests', description: 'Use Vitest', priority: 'High', dueDate: '2024-01-01', columnId: 'col-1' },
            ],
            theme: 'dark'
        };
    }

    private saveState() {
        localStorage.setItem('kanban-state', JSON.stringify(this.state));
        this.updateStats();
    }

    private setupEventListeners() {
        this.themeToggle.addEventListener('click', () => {
            this.state.theme = this.state.theme === 'dark' ? 'light' : 'dark';
            this.applyTheme();
            this.saveState();
        });

        this.searchInput.addEventListener('input', () => this.render());
        this.priorityFilter.addEventListener('change', () => this.render());
    }

    private applyTheme() {
        document.documentElement.setAttribute('data-theme', this.state.theme);
    }

    private render() {
        this.boardElement.innerHTML = '';
        const searchTerm = this.searchInput.value.toLowerCase();
        const priorityTerm = this.priorityFilter.value;

        this.state.columns.forEach(col => {
            const colEl = document.createElement('div');
            colEl.className = 'column';
            colEl.dataset.id = col.id;

            const header = document.createElement('div');
            header.className = 'column-header';
            header.innerHTML = `
                <span class="col-title">${col.title}</span>
                <button class="delete-col-btn" title="Delete Column">🗑️</button>
            `;
            
            header.querySelector('.col-title')!.addEventListener('dblclick', () => this.renameColumn(col.id));
            header.querySelector('.delete-col-btn')!.addEventListener('click', (e) => {
                e.stopPropagation();
                this.deleteColumn(col.id);
            });

            const cardsContainer = document.createElement('div');
            cardsContainer.className = 'cards-container';
            cardsContainer.dataset.id = col.id;

            const filteredCards = this.state.cards.filter(card => {
                return card.columnId === col.id && 
                       card.title.toLowerCase().includes(searchTerm) && 
                       (priorityTerm === 'All' || card.priority === priorityTerm);
            });

            filteredCards.forEach(card => {
                const cardEl = this.createCardElement(card);
                cardsContainer.appendChild(cardEl);
            });

            const addCardBtn = document.createElement('button');
            addCardBtn.className = 'add-card-btn';
            addCardBtn.innerText = '+ Add card';
            addCardBtn.onclick = () => this.showAddCardForm(col.id);

            colEl.appendChild(header);
            colEl.appendChild(cardsContainer);
            colEl.appendChild(addCardBtn);

            this.setupDragAndDrop(colEl, cardsContainer);
            this.boardElement.appendChild(colEl);
        });

        const addColBtn = document.createElement('button');
        addColBtn.className = 'add-col-btn';
        addColBtn.innerText = '+ Add Column';
        addColBtn.onclick = () => this.addColumn();
        this.boardElement.appendChild(addColBtn);

        this.updateStats();
    }

    private createCardElement(card: Card) {
        const el = document.createElement('div');
        el.className = `card ${card.columnId === 'col-4' || this.state.columns.find(c => c.id === card.columnId)?.title === 'Done' ? 'done' : ''}`;
        el.draggable = true;
        el.dataset.id = card.id;

        const isOverdue = new Date(card.dueDate) < new Date() && card.columnId !== 'col-4';

        el.innerHTML = `
            <button class="delete-card-btn">×</button>
            <span class="card-title">${card.title}</span>
            <div class="card-description">${card.description || ''}</div>
            <div class="card-footer">
                <span class="badge badge-${card.priority.toLowerCase()}">${card.priority}</span>
                <span class="due-date ${isOverdue ? 'overdue' : ''}">${isOverdue ? '⚠️ ' : ''}${card.dueDate}</span>
            </div>
        `;

        el.querySelector('.card-title')!.onclick = () => {
            el.querySelector('.card-description')?.classList.toggle('visible');
        };

        el.querySelector('.delete-card-btn')!.onclick = () => this.deleteCard(card.id);

        el.addEventListener('dragstart', (e) => {
            el.classList.add('dragging');
            e.dataTransfer?.setData('text/plain', card.id);
        });

        el.addEventListener('dragend', () => {
            el.classList.remove('dragging');
        });

        return el;
    }

    private setupDragAndDrop(colEl: HTMLElement, container: HTMLElement) {
        colEl.addEventListener('dragover', (e) => {
            e.preventDefault();
            colEl.classList.add('drag-over');
        });

        colEl.addEventListener('dragleave', () => {
            colEl.classList.remove('drag-over');
        });

        colEl.addEventListener('drop', (e) => {
            e.preventDefault();
            colEl.classList.remove('drag-over');
            const cardId = e.dataTransfer?.getData('text/plain');
            if (!cardId) return;

            const card = this.state.cards.find(c => c.id === cardId);
            if (card) {
                card.columnId = col.id; // Wait, col is not defined here. Use colEl.dataset.id
            }
        });
    }

    // Fix the scope issue in setupDragAndDrop
    private setupDragAndDropFixed(colEl: HTMLElement, container: HTMLElement) {
        const colId = colEl.dataset.id!;
        
        colEl.addEventListener('dragover', (e) => {
            e.preventDefault();
            colEl.classList.add('drag-over');
        });

        colEl.addEventListener('dragleave', () => {
            colEl.classList.remove('drag-over');
        });

        colEl.addEventListener('drop', (e) => {
            e.preventDefault();
            colEl.classList.remove('drag-over');
            const cardId = e.dataTransfer?.getData('text/plain');
            if (!cardId) return;

            const card = this.state.cards.find(c => c.id === cardId);
            if (card) {
                card.columnId = colId;
                this.saveState();
                this.render();
            }
        });
    }

    private renameColumn(id: string) {
        const col = this.state.columns.find(c => c.id === id);
        if (!col) return;
        const newTitle = prompt('Enter new column title:', col.title);
        if (newTitle && newTitle.trim()) {
            col.title = newTitle.trim();
            this.saveState();
            this.render();
        }
    }

    private deleteColumn(id: string) {
        const hasCards = this.state.cards.some(c => c.columnId === id);
        if (hasCards) {
            alert('Cannot delete a column that contains cards.');
            return;
        }
        this.state.columns = this.state.columns.filter(c => c.id !== id);
        this.saveState();
        this.render();
    }

    private deleteCard(id: string) {
        this.state.cards = this.state.cards.filter(c => c.id !== id);
        this.saveState();
        this.render();
    }

    private addColumn() {
        const title = prompt('Enter column title:');
        if (title && title.trim()) {
            this.state.columns.push({ id: `col-${Date.now()}`, title: title.trim() });
            this.saveState();
            this.render();
        }
    }

    private showAddCardForm(columnId: string) {
        const overlay = document.createElement('div');
        overlay.className = 'overlay';
        
        const form = document.createElement('div');
        form.className = 'card-form';
        form.innerHTML = `
            <input type="text" id="form-title" placeholder="Title (required)" required />
            <textarea id="form-desc" placeholder="Description (optional)"></textarea>
            <select id="form-priority">
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
            </select>
            <input type="date" id="form-date" />
            <div class="form-actions">
                <button class="btn-cancel">Cancel</button>
                <button class="btn-save">Save</button>
            </div>
        `;

        document.body.appendChild(overlay);
        document.body.appendChild(form);

        const saveBtn = form.querySelector('.btn-save')!;
        const cancelBtn = form.querySelector('.btn-cancel')!;

        const close = () => {
            document.body.removeChild(overlay);
            document.body.removeChild(form);
        };

        cancelBtn.onclick = close;
        saveBtn.onclick = () => {
            const title = (document.getElementById('form-title') as HTMLInputElement).value;
            const desc = (document.getElementById('form-desc') as HTMLTextAreaElement).value;
            const priority = (document.getElementById('form-priority') as HTMLSelectElement).value as any;
            const date = (document.getElementById('form-date') as HTMLInputElement).value;

            if (!title) {
                alert('Title is required');
                return;
            }
            if (!date) {
                alert('Due date is required');
                return;
            }

            this.state.cards.push({
                id: `card-${Date.now()}`,
                title,
                description: desc,
                priority,
                dueDate: date,
                columnId
            });
            this.saveState();
            this.render();
            close();
        };
    }

    private updateStats() {
        const total = this.state.cards.length;
        const overdue = this.state.cards.filter(c => new Date(c.dueDate) < new Date() && c.columnId !== 'col-4').length;
        const done = this.state.cards.filter(c => {
            const col = this.state.columns.find(col => col.id === c.columnId);
            return col?.title === 'Done';
        }).length;
        const rate = total === 0 ? 0 : Math.round((done / total) * 100);

        document.getElementById('stat-total')!.innerText = total.toString();
        document.getElementById('stat-overdue')!.innerText = overdue.toString();
        document.getElementById('stat-done')!.innerText = done.toString();
        document.getElementById('stat-rate')!.innerText = `${rate}%`;
    }
}

// Override the setupDragAndDrop with the fixed version
(KanbanBoard.prototype as any).setupDragAndDrop = KanbanBoard.prototype.setupDragAndDropFixed;

new KanbanBoard();
