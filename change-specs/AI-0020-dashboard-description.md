# AI-0020: Project description for the dashboard

- **Status:** Implemented
- **Type:** Change

## Summary
`workbench.yaml` tells the maintainer's project dashboard how to list this repository. The app does not change.

## Motivation
The dashboard kept these details in its own list. They belong to the repository they describe, so that a changed port or start command is updated in the same place.

## Scope
- In: `workbench.yaml` with name, IDE, start command, port and version file, and one line about it in `AGENTS.md`.
- Out: anything the app, its build or its release uses.

## Decisions
- Each repository describes itself (decided by the maintainer).
- The file is public, so nothing secret goes into it.

## Acceptance criteria
- [x] The dashboard lists the project as before.
- [x] The port matches the one in the development configuration.

## Doc updates
AGENTS.md only.
