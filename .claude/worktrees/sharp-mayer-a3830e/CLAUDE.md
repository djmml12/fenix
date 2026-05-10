# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Working Rules

1. Think before acting. Read existing files before writing code.
2. Be concise in output but thorough in reasoning.
3. Prefer editing over rewriting whole files.
4. Do not re-read files you have already read unless the file may have changed.
5. Test your code before declaring done.
6. No sycophantic openers or closing fluff.
7. Keep solutions simple and direct.
8. User instructions always override this file.

## Project Overview

**Fénix 2.0** — a full-stack POS (Point of Sale) system. Monorepo with npm workspaces containing a desktop Electron app, tablet/mobile web interfaces, a Node.js/Express backend, and shared packages.

## Commands

### Backend (`apps/backend`)
```bash
npm run dev          # Start with nodemon (auto-reload)
npm start            # Production start
npm run build        # Syntax-check all .js files
npm run init-db      # Create DB schema and seed data
npm run create-admin # Create admin user
```

### Desktop (`apps/pos-desktop`)
```bash
npm run dev            # Vite dev server only
npm run electron:dev   # Vite + Electron concurrently (full dev mode)
npm run build          # tsc + vite production build
npm run electron       # Run Electron on built dist/
npm run build:electron # Build + package NSIS installer
```

### Tablet (`apps/pos-tablet`)
```bash
npm run dev     # Vite dev server
npm run build   # tsc + vite production build
npm run preview # Preview built app
```

### PostgreSQL (Windows)
```bash
start-postgres.bat   # Start local Postgres instance
stop-postgres.bat    # Stop it
```

## Architecture

### Monorepo layout
```
apps/backend         Express API server (Node.js ES modules)
apps/pos-desktop     Electron + React/TypeScript desktop app
apps/pos-tablet      React/TypeScript tablet web app
apps/pos-mobile      Mobile app (minimal, early stage)
packages/ui-kit      Shared React components (@pos/ui-kit)
packages/api-client  Shared API client (@pos/api-client)
packages/shred-types Shared TypeScript types (@pos/shred-types)
```

### Backend (Express, port 3000)
Follows an MVC-like pattern: `routes/ → controllers/ → services/ → models/ → PostgreSQL`. Key route groups: `/api/auth`, `/api/products`, `/api/categories`, `/api/sales`, `/api/orders`, `/api/reports`, `/api/users`, `/api/roles`, `/api/settings`, `/api/print`.

Auth uses JWT tokens; backend middleware validates them on protected routes.

### Desktop app (Electron)
- `main.js` — Electron main process: spawns the backend server, manages the BrowserWindow, handles IPC for printing (ESC/POS, receipt PDF), and manages `pos.db` in AppData.
- `preload.js` — IPC bridge exposed to the renderer.
- `src/` — React/TypeScript renderer; mirrors the tablet structure.

### Frontend feature structure (desktop & tablet share this pattern)
```
src/features/auth/      Login
src/features/pos/       POS sales screen, open orders
src/features/admin/     Product, staff, category management
src/features/reports/   Dashboard, logout summary
src/features/sales/     Sales history and management
src/services/api.ts     Central apiRequest() → http://localhost:3000
```

### Data flow (sale example)
1. UI calls `apiRequest('/sales', { method: 'POST', body })` with JWT in header.
2. Express route → SalesController → `sales.service.createSale()` → PostgreSQL.
3. On success, desktop can print receipt via IPC → Electron main → system printer.

### Database
PostgreSQL. Schema initialized by `apps/backend/src/config/db.init.js`. Key table groups: auth (`roles`, `permissions`, `users`), catalog (`categories`, `products`, `inventory_movements`), transactions (`sales`, `sale_items`, `orders`, `order_items`). Connection pool configured via `.env`.
