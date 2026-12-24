# AI-0014: Follow the current Mistral Vibe documentation

- **Status:** Implemented
- **Type:** Change

## Summary
The Mistral Vibe scanner evaluates the settings that the first docs check found missing (issue #36).

## Motivation
An excluded `auto-approve` was still reported, and prompts for sensitive files were not shown.

## Scope
- In: points 1 to 3 of issue #36. Point 4 is settled by [AI-0011](AI-0011-undocumented-sources.md).
- Out: discovering custom agents, rules for shell commands.

## Behaviour
See the [specification](../docs/mistral-vibe-scanner.md), sections 4 to 7.

## Decisions
- Where the documentation leaves a case open, the reading with more access is used.
- `disabled_tools = ["windows_shell"]` alone does not remove the shell, unlike point 2 of the issue asks: Vibe 3.2.9 has no tool of that name (its source calls it `powershell`), so hiding the shell would understate the access.

## Acceptance criteria
- [x] An excluded `auto-approve` is not reported.
- [x] Own sensitive patterns appear as rules with effect Ask.
- [x] `windows_shell` is evaluated.

## Doc updates
`CHANGELOG.md`, `docs/mistral-vibe-scanner.md`, `docs/docs-watch/mistral-vibe.json`
