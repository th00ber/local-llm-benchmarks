import { describe, it, expect, beforeEach } from 'vitest';

// Mock localStorage for testing
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  
  return {
    getItem(key: string) {
      return store[key] || null;
    },
    setItem(key: string, value: string) {
      store[key] = value.toString();
    },
    clear() {
      store = {};
    }
  };
})();

// @ts-ignore - Mocking window.localStorage for testing
global.window = {
  localStorage: localStorageMock as any
} as any;

// Mock DOM elements for testing
class MockKanbanBoard {
  private state: any = {
    columns: [],
    cards: {}
  };

  constructor() {
    this.initializeBoard();
  }

  private initializeBoard(): void {
    const defaultColumns = [
      { id: '1', title: 'Backlog' },
      { id: '2', title: 'To Do' },
      { id: '3', title: 'In Progress' },
      { id: '4', title: 'Done' }
    ];

    this.state.columns = defaultColumns.map((col: any) => ({
      ...col,
      cardIds: []
    }));
  }

  public getState() {
    return this.state;
  }

  public createCard(columnId: string, title: string, priority: 'low' | 'medium' | 'high', 
                   dueDate?: string, description?: string): void {
    const cardId = Date.now().toString();
    const newCard = {
      id: cardId,
      title,
      priority,
      ...(description && { description }),
      ...(dueDate && { dueDate })
    };

    this.state.cards[cardId] = newCard;

    const column = this.state.columns.find((col: any) => col.id === columnId);
    if (column) {
      column.cardIds.push(cardId);
    }
  }

  public deleteCard(cardId: string): void {
    this.state.columns.forEach((column: any) => {
      column.cardIds = column.cardIds.filter((id: string) => id !== cardId);
    });

    delete this.state.cards[cardId];
  }

  public createColumn(title: string): void {
    const columnId = Date.now().toString();
    const newColumn = {
      id: columnId,
      title,
      cardIds: []
    };

    this.state.columns.push(newColumn);
  }

  public deleteColumn(columnId: string): void {
    const column = this.state.columns.find((col: any) => col.id === columnId);
    if (!column || (column.cardIds && column.cardIds.length > 0)) {
      return;
    }

    this.state.columns = this.state.columns.filter((col: any) => col.id !== columnId);
  }
}

describe('Kanban Board', () => {
  beforeEach(() => {
    localStorageMock.clear();
  });

  it('should initialize with default columns', () => {
    const board = new MockKanbanBoard();
    expect(board.getState().columns.length).toBe(4);
    expect(board.getState().columns[0].title).toBe('Backlog');
    expect(board.getState().columns[1].title).toBe('To Do');
    expect(board.getState().columns[2].title).toBe('In Progress');
    expect(board.getState().columns[3].title).toBe('Done');
  });

  it('should create cards in columns', () => {
    const board = new MockKanbanBoard();
    board.createCard('1', 'Test Card', 'medium');
    
    expect(Object.keys(board.getState().cards).length).toBe(1);
    expect(board.getState().columns[0].cardIds.length).toBe(1);
  });

  it('should delete cards from all columns', () => {
    const board = new MockKanbanBoard();
    board.createCard('1', 'Test Card', 'medium');
    const cardId = Object.keys(board.getState().cards)[0];
    
    board.deleteCard(cardId);
    
    expect(Object.keys(board.getState().cards).length).toBe(0);
    expect(board.getState().columns[0].cardIds.length).toBe(0);
  });

  it('should create new columns', () => {
    const board = new MockKanbanBoard();
    const initialCount = board.getState().columns.length;
    
    board.createColumn('New Column');
    
    expect(board.getState().columns.length).toBe(initialCount + 1);
    expect(board.getState().columns[initialCount].title).toBe('New Column');
  });

  it('should not delete non-empty columns', () => {
    const board = new MockKanbanBoard();
    board.createCard('1', 'Test Card', 'medium');
    const columnId = board.getState().columns[0].id;
    
    board.deleteColumn(columnId);
    
    expect(board.getState().columns.length).toBe(4);
  });

  it('should allow deleting empty columns', () => {
    const board = new MockKanbanBoard();
    const columnId = board.getState().columns[0].id;
    
    board.deleteColumn(columnId);
    
    expect(board.getState().columns.length).toBe(3);
  });

  it('should handle card with all fields', () => {
    const board = new MockKanbanBoard();
    board.createCard('1', 'Test Card', 'high', '2024-12-31', 'This is a test description');
    
    const card = Object.values(board.getState().cards)[0];
    expect(card.title).toBe('Test Card');
    expect(card.priority).toBe('high');
    expect(card.dueDate).toBe('2024-12-31');
    expect(card.description).toBe('This is a test description');
  });
});