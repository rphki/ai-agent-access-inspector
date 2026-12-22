# AI-0001: Documentation foundation

- **Status:** Implemented
- **Type:** Change

## Summary
The repository gets the same document structure as PhotoWrench: `SPEC.md` for what the application does, `ARCHITECTURE.md` for how it is built, `AGENTS.md` as the only instruction file for coding agents, and change specs. The application does not change.

## Motivation
No file described the current behaviour, and existing documents had become outdated: the architecture did not mention the Codex scanner, and the roadmap listed columns and a filter that were removed in `0.5.0`. The rules were split between `CLAUDE.md` and `AGENTS.md`.

## Scope
- In: `SPEC.md`, `ARCHITECTURE.md` (moved from `docs/`), `AGENTS.md`, `change-specs/`, a shorter roadmap, references in code comments and documents.
- Out: file-specific rules, Git hooks, agent hooks and automatic check selection. They follow in a separate change.

## Decisions
- `CLAUDE.md` is removed. Claude Code reads `AGENTS.md` directly if there is no `CLAUDE.md` or `CLAUDE.local.md` in the folder or above it (version 2.1.277 or later).
- An implementation request ends with a pull request. Merging stays with the maintainer.
- The phases before this spec are not rewritten as specs. The previous roadmap stays available at tag `v0.6.0`.

## Acceptance criteria
- Every rule of the old `CLAUDE.md` is in `AGENTS.md`, or was changed deliberately.
- The section *Checks and security* stays identical to the one in PhotoWrench.
- All relative links and anchors in the Markdown files resolve.
- `SPEC.md` matches the code.
