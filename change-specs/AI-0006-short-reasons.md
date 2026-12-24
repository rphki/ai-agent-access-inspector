# AI-0006: Short reasons for access

- **Status:** Implemented
- **Type:** Feature

## Summary
Clicking an agent in the details shows why it has access: a short reason, who set it and the file. This replaces the list *Where does this come from?*.

## Motivation
The old list showed explanations, paths, JSON positions and values of all agents in one block. It was hard to read and did not say which entry belonged to which agent.

## Scope
- In: details and *Not in the tree* in the GUI, computed from the existing scan report.
- Out: scanners, data model, CLI, export.

## Behaviour
See [SPEC.md](../SPEC.md#details).

## Decisions
- One row is open at a time, so the view stays short.
- Findings with the same reason, origin and file share a line that lists the places.
- The exact position, the value and the full explanation move to tooltips; the export still contains everything.
- The short texts are GUI texts, not part of the core catalog, because only the GUI uses them. A test fails if an explanation has none.
- Several MCP servers with access to the whole computer share one row, because all of them run with the rights of the user.

## Acceptance criteria
- Every access in the tree has at least one reason in the row of its agent.
- Every explanation of the core has a short text in English and German.

## Doc updates
`README.md`, `SPEC.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `docs/security-checks.md`.
