# fusefall

Fusefall is a fast multiplayer word-reaction browser game. Players are shown a
letter fragment and must enter a valid, unused word containing that fragment
before the timer runs out. Rooms host 2–6 players.

This repository currently contains the **project foundation only**: the
application shell, tooling and folder structure. Gameplay, multiplayer,
accounts, persistence, sound and final UI are intentionally not implemented yet.

## Tech stack

- React + TypeScript
- Vite
- Tailwind CSS
- ESLint

## Requirements

- Node.js 20.19+ (or 22.12+)
- npm

## Install dependencies

```bash
npm install
```

## Run locally

```bash
npm run dev
```

Vite prints the local URL (by default `http://localhost:5173`).

## Build for production

```bash
npm run build
```

The compiled site is written to `dist/`. To inspect the production build
locally:

```bash
npm run preview
```

## Lint

```bash
npm run lint
```

## Project structure

```
src/
  components/   Shared presentational components
  features/     Feature modules (game, rooms, lobby, ...)
  lib/          Framework-agnostic helpers and utilities
  styles/       Global styles and Tailwind entry
  types/        Shared TypeScript types
  App.tsx       Application shell
  main.tsx      Entry point
```
