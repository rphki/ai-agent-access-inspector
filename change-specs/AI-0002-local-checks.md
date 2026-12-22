# AI-0002: Automatic local checks

- **Status:** Implemented
- **Type:** Change

## Summary
A script selects and runs the checks that match a change. Git hooks and a Claude Code hook call it, so that checks are neither forgotten nor run without need. Short rules remind Claude Code of what matters for scanners, texts and fixtures. The application does not change.

## Motivation
Pull requests start no CI, so the local checks are the only ones. Until now they were chosen by hand from a table in `AGENTS.md`.

## Scope
- In: `scripts/local-checks.mjs` with tests, `.githooks/`, a `Stop` hook in `.claude/settings.json`, `.claude/rules/`.
- Out: tooling for starting and submitting tasks, hooks for other coding agents, starting CI, Clippy for other platforms.

## Behaviour

| Call | Looks at | Runs |
|---|---|---|
| `pnpm check:changes` | branch and working tree | all matching checks |
| `pnpm check:all` | – | everything, ignoring earlier results |
| pre-commit hook | staged files | matching fast checks: format, Clippy, types, ESLint |
| pre-push hook | commits to be pushed | all matching checks |
| Claude Code, end of a turn | branch and working tree | all matching checks except the audits |

- A check that passed is skipped until a file it depends on, or a tool version, changes. Audits always run, because their result also depends on newly published advisories.
- Checks of Rust, frontend and the rest run in parallel. Output is shown only for failed checks.
- A missing optional tool (`cargo-deny`, Ruby) is reported and does not fail the run.
- If the files on disk differ from what is committed or pushed, the script warns, because it checks the files on disk.
- The Claude Code hook reports a failure once per turn and then lets the turn end, so that it cannot loop.

`pnpm install` activates the Git hooks by setting `core.hooksPath` for this repository. `git commit --no-verify` and `git push --no-verify` skip them.

## Decisions
- Same idea as in PhotoWrench, but a smaller script of its own: this repository has no WebAssembly build, cloud sessions or task tooling.
- Unknown files select everything, so a new kind of file cannot go unchecked.
- `fixtures/` also selects the frontend checks, because frontend tests import `expected.json` files. The table in `AGENTS.md` had missed that.
- The rules in `.claude/rules/` only point to steps and documents. All binding rules stay in `AGENTS.md`, which every agent reads.

## Acceptance criteria
- Tests cover the selection by file, by mode and the reuse of results.
- A failing check blocks a commit, a push and the first end of a Claude Code turn.
- A change to Markdown only runs nothing.

## Doc updates
`AGENTS.md`, `ARCHITECTURE.md`, `CONTRIBUTING.md`, `docs/onboarding.md`, `docs/roadmap.md`, `CHANGELOG.md`.
