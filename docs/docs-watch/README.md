# Docs watch

The scanners support documented behaviour only, and the documentation changes often. The files in this folder record which state of the documentation each scanner was compared with. The skill [docs-watch](../../.claude/skills/docs-watch/SKILL.md) compares it with today's documentation, writes an issue about what must be implemented and keeps a report of each run in [change-scans/](../../change-scans/).

```bash
node scripts/docs-watch.mjs check                 # all agents, or name some
node scripts/docs-watch.mjs accept codex sandbox_mode https://learn.chatgpt.com/docs/permissions.md
```

`check` only reads. It needs access to `code.claude.com`, `learn.chatgpt.com` and `docs.mistral.ai`. It fails with `NOT CHECKED` if a page cannot be loaded or is no longer recognised.

## Files

One file per agent:

| Field | Content |
|---|---|
| `references` | pages that list the settings; `atLeast` is the number of settings below which the page format counts as changed, `topics` limits a page to matching settings |
| `settings` | settings with a role in the scanner: `evaluated`, or `open` with the number of the `issue`; with the documented default and short hashes of the documented lines |
| `ignored` | settings that were looked at and left out, grouped by reason; a trailing `*` matches any ending |
| `pages` | further pages the specification is based on, with short hashes of their lines |
| `index` | the vendor's list of all pages, used to find new ones |
| `otherPages` | pages from that list that are known and not compared |
| `undocumented` | what the scanner reads although the watched pages do not describe it |

The documentation itself is not stored, only hashes. So the check can show which lines are new, but only the number of lines that are gone.

## Changing the recorded state

- Only in the pull request that implements an issue, together with the scanner and its specification: set the settings to `evaluated` or move them to `ignored`, then run `accept` for the settings and pages that were reviewed.
- `accept` means "read and compared", so never run it only to silence the check. `--all` is meant for the first record of an agent.
- A new scanner gets its own file.

## Limits

- The first record is of 2026-12-24. The reference pages were compared setting by setting. Of the long pages about settings, managed configuration and MCP servers, only the statements about access were looked up; they were not read from beginning to end.
- What a vendor does not document stays invisible.
