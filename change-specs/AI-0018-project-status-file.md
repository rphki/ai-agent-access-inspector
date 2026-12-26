# AI-0018: Optional project status file

- **Status:** Implemented
- **Type:** Change

## Summary
`AGENTS.md` describes an optional `STATUS.md` that the maintainer's project dashboard reads. The app does not change.

## Motivation
The dashboard covers several repositories and must only show what is written down somewhere. All repositories follow the same rule, whichever coding agent works in them.

## Scope
- In: the rule in `AGENTS.md`.
- Out: a `STATUS.md` for this repository. There is nothing to say that the repository does not already show.

## Decisions
- The file is optional, and nothing secret goes into it (decided by the maintainer).
- The field names are German, the same in all repositories.

## Acceptance criteria
- [x] The rule is in `AGENTS.md` and says that a missing file is not an error.

## Doc updates
AGENTS.md only.
