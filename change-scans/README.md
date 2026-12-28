# Change scans

The scanners support documented behaviour only, and the vendors change their documentation often. Once a week, on Monday morning, a coding agent compares the documentation of Claude Code, Codex and Mistral Vibe with the state the scanners were built for.

1. [scripts/docs-watch.mjs](../scripts/docs-watch.mjs) reports what differs from the recorded state in [docs/docs-watch/](../docs/docs-watch/README.md).
2. The agent reads the changed sections and decides what affects which folders an agent can access, and whether it asks first.
3. Each relevant point goes into a GitHub issue. Nothing is implemented without the maintainer.
4. The result is written to `check-YYYY-MM-DD.md` in this folder and offered as a pull request.

The agent follows the skill [docs-watch](../.claude/skills/docs-watch/SKILL.md). The reports are its own assessment and can be wrong.
