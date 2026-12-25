# AI-0017: Collapsible checked agents

- **Status:** Implemented
- **Type:** Change

## Summary
The area *Checked agents* below the tree can be collapsed to one line and links to the About window.

## Motivation
The area takes space from the tree, although it rarely changes.

## Behaviour
See [SPEC.md](../SPEC.md#checked-agents).

## Decisions
- The line *An overview, not a guarantee* is removed from the main window (requested by the maintainer). It stays in *What is checked?*. This changes [AI-0009](AI-0009-limits-explained.md), where it was always visible.
- The state is kept in `localStorage` like the language, because it is only a display preference.
- The collapsed line and the link use the short name *AIAA Inspector*, because the full name is too long there (decided by the maintainer).

## Acceptance criteria
- [x] Collapsed, one line is left; the state survives a restart.
- [x] The link opens the same About window as the menu.
