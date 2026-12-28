# AI-0022: Keep docs check reports in the repository

- **Status:** Implemented
- **Type:** Change

## Summary
Every run of the docs check writes its result to `change-scans/check-YYYY-MM-DD.md` and offers it as a pull request. The app does not change.

## Motivation
The maintainer wants the results in the repository, also for weeks without an issue.

## Scope
- In: step 4 of the skill `docs-watch`, the report of 2026-12-28.
- Out: reports for earlier runs, changes to `scripts/docs-watch.mjs`.

## Decisions
- One file per run, in English like everything in the repository. It holds no local paths, names or real configuration.
- `main` accepts changes through pull requests only, so the maintainer merges each report.

## Acceptance criteria
- [x] The skill says where the report goes and how it reaches `main`.
- [x] `change-scans/check-2026-12-28.md` exists.

## Doc updates
The skill and `docs/docs-watch/README.md`.
