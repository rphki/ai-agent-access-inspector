# AI-0013: Evaluate the managed requirements of Codex

- **Status:** Implemented
- **Type:** Change

## Summary
The Codex scanner evaluates the requirements and Windows settings that the first docs check found missing (issue #35).

## Motivation
On devices managed by an administrator, the app could show full access that is not allowed, or miss rules of a managed profile.

## Scope
- In: every point of issue #35.
- Out: cloud requirements, which are not visible locally, and MCP servers bundled with plugins.

## Behaviour
See the [specification](../docs/codex-scanner.md), sections 4.1, 4.2 and 4.5.

## Decisions
- If a managed default is missing or not allowed, the documentation covers only one case. In the others the scanner shows an allowed profile, preferably `:workspace`, so that access is not hidden.
- `regex` matchers count as matching. They would need another dependency, and a server too many in the report is better than one too few.
- With `features.prefer_mxc`, the finding about commands without a sandbox stays, with confidence Low, because the scan cannot see whether the device supports MXC.
- With `allow_local = false`, the findings stay in the report but are marked as not effective, and the GUI lists them under *Not in the tree*.

## Acceptance criteria
- [x] Each point of the issue has a fixture or a unit test.
- [x] A managed list of profiles overrides a configured `danger-full-access`.

## Doc updates
`CHANGELOG.md`, `docs/codex-scanner.md`, `docs/docs-watch/codex.json`
