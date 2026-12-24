# AI-0005: Show the supported agents

- **Status:** Implemented
- **Type:** Feature

## Summary
The GUI always shows which agents it checks and whether each was found, and explains what is out of scope. The README and `SPEC.md` state the same boundary.

## Motivation
Nothing in the GUI said which agents are supported. If an agent was missing, users could not tell whether it was not installed, had no access or is not supported at all.

## Scope
- In: the GUI, computed from the existing scan report; documentation of the scope.
- Out: scanners, data model, CLI, export.

## Behaviour
See [SPEC.md](../SPEC.md#checked-agents).

## Decisions
- Standalone local agents with readable configuration files are in scope. Editors with built-in agents, such as Cursor, are not.
- The list stays visible below the tree instead of in the menu, also when all agents were found.
- *Agents* in the menu stays: it shows the settings of each agent, not the scope.

## Acceptance criteria
- Every supported agent is visible without a click, also if none was found.
- One click shows what is not checked.

## Doc updates
`README.md`, `SPEC.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `docs/roadmap.md`, `docs/adding-a-scanner.md`, `docs/security-checks.md`.
