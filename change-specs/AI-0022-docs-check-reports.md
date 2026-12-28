# AI-0022: Keep docs check reports in the repository

- **Status:** Implemented
- **Type:** Change

## Summary
Every run of the docs check writes its result to `change-scans/check-YYYY-MM-DD.md` and offers it as a pull request. The app does not change.

## Motivation
The maintainer wants the results in the repository, also for weeks without an issue, and an explanation next to them, so that the process is visible.

## Scope
- In: step 4 of the skill `docs-watch`, the report of 2026-12-28, `change-scans/README.md`, which explains the scans.
- Out: reports for earlier runs, changes to `scripts/docs-watch.mjs`.

## Decisions
- One file per run, in English like everything in the repository. It holds no local paths, names or real configuration.
- `main` accepts changes through pull requests only, so the maintainer merges each report.

- The skill stays in `.claude/skills/`, where Claude Code finds it; the README links to it (decided by the maintainer).

## Acceptance criteria
- [x] The skill says where the report goes and how it reaches `main`.
- [x] `change-scans/check-2026-12-28.md` exists.

## Doc updates
The skill, `docs/docs-watch/README.md` and `ARCHITECTURE.md`.
