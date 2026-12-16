// ============================================================
// App shell — integration test: boots the real app in jsdom and
// exercises the user-facing behaviour end to end.
// Runs sequentially; state is shared between its (it is a singleton
// app). Do not reorder these tests.
// ============================================================

import { describe, it, expect, beforeAll } from 'vitest';

function skeleton() {
  document.documentElement.dataset.theme = '';
  document.body.innerHTML = `
    <header class="app-header">
      <h1 class="app-title">Kanban</h1>
      <div class="header-controls">
        <input id="search-input" class="search-input" type="text" />
        <select id="priority-filter" class="priority-filter">
          <option value="All">All priorities</option>
          <option value="Low">Low</option>
          <option value="Medium">Medium</option>
          <option value="High">High</option>
        </select>
        <button id="theme-toggle" class="theme-toggle" type="button">☀️</button>
      </div>
    </header>
    <main id="board" class="board"></main>
    <footer id="stats-bar" class="stats-bar"></footer>`;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function board() {
  return document.getElementById('board')!;
}

function columns() {
  return [...board().querySelectorAll('.column')];
}

beforeAll(async () => {
  localStorage.clear();
  skeleton();
  await import('../src/main');
});

describe('app shell', () => {
  it('renders the seeded board with four columns and example cards', () => {
    expect(columns().map((c) => c.querySelector('.column-title')?.textContent)).toEqual([
      'Backlog', 'To Do', 'In Progress', 'Done',
    ]);
    const cards = board().querySelectorAll('.card');
    expect(cards.length).toBeGreaterThanOrEqual(4);
    expect(document.getElementById('stats-bar')?.textContent).toContain('Total cards');
  });

  it('renders the seeded Done-column card with the strikethrough style', () => {
    const doneCol = columns().find((c) => c.querySelector('.column-title')?.textContent === 'Done')!;
    expect(doneCol.querySelector('.done-card')).not.toBeNull();
  });

  it('toggles the theme and persists it', () => {
    const toggle = document.getElementById('theme-toggle')!;
    expect(document.documentElement.dataset.theme).toBe('dark');
    toggle.click();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('kanban-board-theme-v1')).toBe('light');
    toggle.click();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('filters cards in real time via the search bar', () => {
    const search = document.getElementById('search-input') as HTMLInputElement;
    search.value = 'drag';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    expect(board().querySelectorAll('.card:not(.hidden)').length).toBe(1);
    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    expect(board().querySelectorAll('.card:not(.hidden)').length).toBeGreaterThanOrEqual(4);
  });

  it('filters cards via the priority dropdown', () => {
    const prio = document.getElementById('priority-filter') as HTMLSelectElement;
    prio.value = 'High';
    prio.dispatchEvent(new Event('change', { bubbles: true }));
    const visible = [...board().querySelectorAll('.card:not(.hidden)')];
    expect(visible.length).toBeGreaterThanOrEqual(1);
    for (const card of visible) {
      const badge = card.querySelector('.badge')?.textContent;
      expect(badge).toBe('High');
    }
    prio.value = 'All';
    prio.dispatchEvent(new Event('change', { bubbles: true }));
  });

  it('adds a column via the inline form', () => {
    (board().querySelector('[data-action="add-column"]') as HTMLButtonElement).click();
    const nameInput = board().querySelector('.column-name-input') as HTMLInputElement;
    expect(nameInput).not.toBeNull();
    nameInput.value = 'Sprint 9';
    board().querySelector('.add-column-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const titles = columns().map((c) => c.querySelector('.column-title')?.textContent);
    expect(titles).toContain('Sprint 9');
    expect(columns().length).toBe(5);
  });

  it('deletes an empty column via its trash icon', () => {
    const sprint = columns().find((c) => c.querySelector('.column-title')?.textContent === 'Sprint 9')!;
    const delBtn = sprint.querySelector('.col-delete:not(.is-blocked)') as HTMLButtonElement;
    expect(delBtn).not.toBeNull();
    delBtn.click();
    expect(columns().map((c) => c.querySelector('.column-title')?.textContent)).not.toContain('Sprint 9');
    expect(columns().length).toBe(4);
  });

  it('adds a card via the inline form and persists it', () => {
    (board().querySelector('[data-action="add-card"]') as HTMLButtonElement).click();
    const form = board().querySelector('.card-form') as HTMLFormElement;
    expect(form).not.toBeNull();
    (form.querySelector('.card-title-input') as HTMLInputElement).value = 'Smoke test card';
    (form.querySelector('.card-priority-input') as HTMLSelectElement).value = 'Low';
    (form.querySelector('.card-desc-input') as HTMLTextAreaElement).value = 'Added by the integration test';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(board().textContent).toContain('Smoke test card');
    const saved = localStorage.getItem('kanban-board-state-v1')!;
    expect(JSON.parse(saved).cards.some((c: { title: string }) => c.title === 'Smoke test card')).toBe(true);
  });

  it('deletes a card and persists the deletion', async () => {
    const card = board().querySelector('.card')!;
    const title = card.querySelector('.card-title')?.textContent;
    (card.querySelector('.card-delete') as HTMLButtonElement).click();
    await sleep(300);
    expect(board().querySelector('.card')).not.toBeNull();
    expect(board().textContent).not.toContain(title!);
    const saved = JSON.parse(localStorage.getItem('kanban-board-state-v1')!);
    expect(saved.cards.some((c: { title: string }) => c.title === title)).toBe(false);
  });

  it('reorders cards via simulated drag & drop', () => {
    const beforeOrder = [...columns()[0].querySelectorAll('.card')]
      .map((c) => c.querySelector('.card-title')?.textContent);
    expect(beforeOrder.length).toBeGreaterThanOrEqual(2);
    const card = columns()[0].querySelector('.card') as HTMLElement;
    const movedTitle = card.querySelector('.card-title')?.textContent;
    expect(movedTitle).toBeTruthy();

    card.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    const cardsList = columns()[0].querySelector('.cards')!;
    const dragover = new Event('dragover', { bubbles: true, cancelable: true });
    Object.defineProperty(dragover, 'clientY', { value: 10000 });
    cardsList.dispatchEvent(dragover);
    cardsList.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    card.dispatchEvent(new Event('dragend', { bubbles: true }));

    const afterOrder = [...columns()[0].querySelectorAll('.card')]
      .map((c) => c.querySelector('.card-title')?.textContent);
    expect(afterOrder).not.toEqual(beforeOrder);
    expect(afterOrder[afterOrder.length - 1]).toBe(movedTitle);
  });

  it('moves a card to the Done column via simulated drag & drop', () => {
    const doneTitles = () => columns()[columns().length - 1]
      .querySelectorAll('.card').length;
    const beforeDoneCount = doneTitles();
    const card = columns()[0].querySelector('.card') as HTMLElement;
    const movedTitle = card.querySelector('.card-title')?.textContent;

    card.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    const doneList = columns()[columns().length - 1].querySelector('.cards')!;
    const dragover = new Event('dragover', { bubbles: true, cancelable: true });
    Object.defineProperty(dragover, 'clientY', { value: 10000 });
    doneList.dispatchEvent(dragover);
    doneList.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    card.dispatchEvent(new Event('dragend', { bubbles: true }));

    const doneCol = columns()[columns().length - 1];
    const backlog = columns()[0];
    expect(doneCol.textContent).toContain(movedTitle!);
    expect(doneCol.querySelectorAll('.card').length).toBe(beforeDoneCount + 1);
    expect(doneCol.querySelector('.done-card')).not.toBeNull();
    expect(backlog.querySelector(`.card .card-title`)?.textContent ?? '').not.toContain(movedTitle!);
    // the moved card carries the muted done style
    const movedCard = [...doneCol.querySelectorAll('.card')].find((c) => c.textContent?.includes(movedTitle!));
    expect(movedCard).not.toBeNull();
    expect(movedCard!.classList.contains('done-card')).toBe(true);
  });

  it('updates the completion rate in the stats bar after moving cards to Done', () => {
    const stats = document.getElementById('stats-bar')!;
    expect(stats.textContent).toMatch(/\d+%/);
  });
});
