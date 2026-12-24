# AI-0012: Follow the current Claude Code documentation

- **Status:** Implemented
- **Type:** Change

## Summary
The Claude Code scanner evaluates the settings and defaults that the first docs check found missing (issue #34).

## Motivation
The most important gap made access look smaller than it is: without a configured mode, Claude Code now starts in `auto` mode, but the app said that it asks.

## Scope
- In: every point of issue #34.
- Out: carrying `Read` and `Edit` rules over to sandboxed commands, and modes of single projects in the tree. Both are listed as limitations in the specification.

## Behaviour
See the [specification](../docs/claude-code-scanner.md), sections 4.1, 4.2 and 11.

## Decisions
- `auto` is assumed without a setting, because it applies to current versions in a terminal and in VS Code, and because the other assumption would hide access. The finding is derived, has confidence Medium and names the exceptions.
- Whether shell commands ask first is now the effect of the shell finding (Ask or Allow) instead of only a line in the summary. So it can differ between projects, and exports contain it.
- If prompts are refused, the shell finding stays with a note: commands that are already allowed still run.
- Default hidden credentials are findings of their own with confidence Medium, because some sessions of the desktop app do not hide them. The GUI names those that exist in the entry for the whole computer, and only if that access comes from sandboxed shell commands alone.

## Acceptance criteria
- [x] Each point of the issue has a fixture that shows the new result.
- [x] Turning the sandbox on no longer looks like more access.
- [x] Settings without effect in a project produce a diagnostic.

## Doc updates
`SPEC.md`, `CHANGELOG.md`, `docs/claude-code-scanner.md`, `docs/privacy.md`, `docs/docs-watch/claude-code.json`
