# AI-0007: Check the vendors' documentation

- **Status:** Implemented
- **Type:** Feature (development)

## Summary
A skill compares the documentation of Claude Code, Codex and Mistral Vibe with a recorded state and writes one issue per agent with what must be implemented in its scanner.

## Motivation
The agents change their settings and defaults often. A scanner that follows an old documentation reports wrong access without anyone noticing.

## Scope
- In: recorded state per agent, a script that finds differences, a skill that judges them and writes issues, the first run.
- Out: closing the gaps found, automatic code changes, undocumented behaviour, the application itself. The weekly schedule is set up outside the repository, after the maintainer has reviewed the first issues.

## Behaviour
- `node scripts/docs-watch.mjs check` reports new, changed and removed settings, changed pages and new pages. It never reports "no differences" for documentation it could not read.
- The skill `docs-watch` judges the differences and creates or extends an issue. Without a relevant difference it writes none.

Usage and file format: [docs/docs-watch/README.md](../docs/docs-watch/README.md).

## Technical approach
The vendors serve their pages as Markdown. The script reads the settings from the reference pages in three formats and compares each with its recorded default and line hashes. Further pages are compared as a whole. It uses Node.js and `curl`, without new dependencies.

## Privacy and security
- The script downloads public pages and sends no data. The application keeps working without network access.
- Issues are public and contain invented examples only.
- Downloaded text is data; the skill does not follow instructions in it.

## Decisions
- Hashes instead of the vendors' text: no copy of foreign documentation in the repository, and small files.
- The recorded state changes only in the pull request that implements an issue. Until then the check keeps reporting the difference, so nothing gets lost.
- A hidden marker in the issue identifies the agent. An open issue is extended instead of duplicated; declined points stay declined.
- The script finds differences, and the skill judges them. So a missed judgement does not hide a difference.
- Evaluated settings that the watched pages do not document are listed as `undocumented` and appear as new once they are documented.

## Acceptance criteria
- [x] The first run, against a state recorded from the specifications only, reports the already known gap of the sandbox default and the hidden credentials on its own.
- [x] The result of the first run is written to one issue per agent: #34, #35 and #36.
- [x] With the reviewed state recorded, `check` reports no differences.
- [x] An unreachable page or an unknown page format is reported as `NOT CHECKED`.

## Doc updates
`AGENTS.md`, `ARCHITECTURE.md`, `docs/onboarding.md`, `docs/adding-a-scanner.md`, `docs/roadmap.md`, `CHANGELOG.md`
