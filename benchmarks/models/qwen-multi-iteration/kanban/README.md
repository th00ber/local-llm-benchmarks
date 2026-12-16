# Kanban Board

A fully self-contained Kanban board for personal task management — dark/light
glassmorphism UI, native HTML5 drag & drop, live search & priority filtering,
localStorage persistence and a live statistics bar.

## Quick start

```bash
npm install
npm run start        # builds and serves http://localhost:8081
```

`npm run start` first bundles the TypeScript app into a single
self-contained `public/index.html` (via esbuild), then serves it with a
zero-dependency Node static server on port **8081** (override with `PORT`).

## Scripts

| Script              | What it does                                             |
| ------------------- | -------------------------------------------------------- |
| `npm run start`     | Build + serve the board on port 8081                     |
| `npm run build`     | Bundle `src/main.ts` and inline it into `public/index.html` |
| `npm test`          | Run the vitest suite (core logic)                        |
| `npm run typecheck` | Type-check the TypeScript sources                        |

## Project layout

```
├── server.mjs               # zero-dependency static server (port 8081)
├── scripts/build.mjs        # esbuild bundle → inline into the HTML template
├── src/
│   ├── types.ts             # domain types (Card, Column, BoardState, Priority)
│   ├── dates.ts             # pure date helpers (ISO dates, overdue check)
│   ├── state.ts             # pure immutable board operations (add/move/delete…)
│   ├── filter.ts            # search + priority filtering
│   ├── stats.ts             # totals / overdue / done / completion rate
│   ├── persistence.ts       # localStorage save/load + payload validation
│   ├── main.ts              # browser entry point (DOM, DnD, events)
│   └── index.template.html  # HTML + full CSS + <script id="app-bundle"> slot
├── tests/                   # vitest suites for the pure core
└── public/index.html        # generated, fully self-contained page
```

## Features

- **Columns** — four defaults (Backlog / To Do / In Progress / Done), add
  custom columns, rename by double-clicking the header, delete (empty only)
  via a hover trash icon.
- **Cards** — title, optional collapsible description, colour-coded priority
  badge (Low/Medium/High), due date that turns red with ⚠️ when overdue,
  hover delete with fade-out. Inline mini-form (no `prompt()`).
- **Drag & drop** — native HTML5 API; move between columns and reorder within
  a column; pulsing drop-zone highlight + insertion indicator; cards in
  *Done* get muted styling with a strikethrough title.
- **Filtering & search** — real-time case-insensitive title search and a
  priority dropdown; hidden cards leave no gaps.
- **Persistence** — the whole board auto-saves to `localStorage` after every
  change and is restored on load (falls back to example cards).
- **Statistics bar** — fixed at the bottom: total, overdue, done and
  completion rate, all live-updating.
- **Design** — dark theme by default with a light-theme toggle, glassmorphism
  columns, Inter from Google Fonts, smooth transitions, responsive horizontal
  scrolling on small screens.
