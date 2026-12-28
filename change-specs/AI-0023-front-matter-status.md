---
status: implemented
updated: 2026-12-28
---

# AI-0023: Status in front matter

- **Type:** Change

## Summary

Change specs carry their status in front matter, and `STATUS.md` uses English field names. The app does not change.

## Motivation

The maintainer's project dashboard lists open specs from all repositories. It reads the same fields everywhere, and everything in the repositories is in English.

## Scope

- In: the template and rules for change specs, the field names of `STATUS.md`, a language rule in `AGENTS.md`.
- Out: front matter in finished specs. They keep their status line in the text and do not appear on the dashboard.

## Behaviour

- `status` is `proposed`, `accepted`, `implemented`, `rejected` or `superseded`. The dashboard shows the first two.
- `priority` (`high`, `medium`) and `updated` are optional.

## Acceptance criteria

- [x] The template in `change-specs/README.md` starts with front matter.
- [x] `AGENTS.md` names the English fields.

## Doc updates

`AGENTS.md` and `change-specs/README.md`.
