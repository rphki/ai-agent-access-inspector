# AI-0019: Own port for the development server

- **Status:** Implemented
- **Type:** Change

## Summary
`pnpm tauri dev` serves the frontend on port 1440 instead of 1420. The released app does not change.

## Motivation
PhotoWrench and BatchSTT also use 1420, the Tauri default, so only one of the three could run in development. The maintainer wants to start them side by side.

## Scope
- In: the port in `vite.config.ts` and `src-tauri/tauri.conf.json`.
- Out: `pnpm dev:demo`, which stays on 1421.

## Acceptance criteria
- [x] Vite and Tauri use the same port, 1440.

## Doc updates
`docs/onboarding.md`.
