# AI-0009: Explain the limits

- **Status:** Implemented
- **Type:** Feature

## Summary
The GUI says that it gives an overview and not a guarantee. It explains how the permissions of the three agents work, how far they can be relied on, and how to isolate an agent in Docker Sandboxes.

## Motivation
The tree can give the impression of precise security. But the agents change every few days, and an agent that writes and runs programs can get around rules in its settings.

## Scope
- In: disclaimer, explanations and links in the GUI; the same statement in `README.md` and `SPEC.md`.
- Out: scanners, data model, CLI, export, advice on the user's own settings.

## Behaviour
See [SPEC.md](../SPEC.md#limits-and-explanations).

## Privacy and security
The GUI opens web pages for the first time. The backend command `open_documentation` takes a name from a fixed list and never an address; the page opens in the default browser. The application itself still loads nothing.

## Decisions
- One line below the list of agents is always visible; everything else is one click away, so the main window stays simple.
- Statements about the agents come from the vendors' documentation, read on 2026-12-24: [Claude Code permissions](https://code.claude.com/docs/en/permissions) and [sandboxing](https://code.claude.com/docs/en/sandboxing), [Codex sandbox](https://learn.chatgpt.com/docs/sandboxing) and [rules](https://learn.chatgpt.com/docs/agent-configuration/rules), [Mistral Vibe permissions](https://docs.mistral.ai/vibe/code/safety-approvals-permissions) and [configuration](https://docs.mistral.ai/vibe/code/cli/configuration-reference), [Docker Sandboxes](https://docs.docker.com/ai/sandboxes/).
- Docker Sandboxes instead of plain containers: it has a guide for all three agents and isolates with a virtual machine. Dev containers are linked as an alternative.
- The disclaimer says that the documentation is checked regularly since the weekly check ([AI-0007](AI-0007-docs-watch.md)) was switched on (2026-12-24). It names no interval, and says that changes need a new version, because the app has no updater.

## Open points
- The `sbx` commands are taken from Docker's documentation and were not run.

## Acceptance criteria
- The main window says without a click that the result is not a guarantee.
- Every agent has an explanation with advantage, drawback, files and links.
- The frontend cannot open any other address.

## Doc updates
`README.md`, `SPEC.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `docs/privacy.md`, `docs/threat-model.md`, `docs/security-checks.md`, `docs/adding-a-scanner.md`.
