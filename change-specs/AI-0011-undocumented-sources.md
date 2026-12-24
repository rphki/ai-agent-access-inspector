# AI-0011: Undocumented sources never reassure

- **Status:** Implemented
- **Type:** Change

## Summary
Undocumented sources stay in the report, marked as uncertain. They may add access but never make it look smaller. Traces of earlier work are called "used here".

## Motivation
Each undocumented source was checked for real access, trace or false alarm. Removing them all would hide real access, e.g. *Full access* selected in the ChatGPT app. But a source that may change without notice must not be the reason for an all-clear.

| Source | What it shows |
|---|---|
| Claude Code: projects in `~/.claude.json`, session logs | traces, plus the documented trust decision |
| Codex: permission mode in `.codex-global-state.json` | real permission |
| Codex: project, chat and output folders in the same file | project list and traces |
| Mistral Vibe: `vibe-path` entries ("always allow") | real permission |
| Mistral Vibe: `local_projects.toml` | projects the user added |
| Mistral Vibe: experimental sandbox | mostly a restriction |
| Mistral Vibe: `cwd` of MCP servers | only resolves relative paths |

## Scope
- In: Codex app mode, texts for traces, the sandbox of Mistral Vibe, the rule for future scanners.
- Out: the documentation gaps in issues 34 to 36, except point 4 of issue 36.

## Behaviour
- **Codex:** *Full access* in the app is always a finding for the whole computer. A lower app mode does not override a configuration that allows more. Without a stored mode the documented default of the app applies.
- **Traces:** folders of Claude Code sessions and projects and of ChatGPT chats are "used here", a trace and not a permanent permission.
- **Mistral Vibe:** with the experimental sandbox the shell finding stays, with a note. Access the sandbox gives without a prompt is still shown; what it blocks is not.

## Acceptance criteria
- App on full access and all folders in `config.toml`: the finding is there.
- App on read-only and `sandbox_mode = "workspace-write"`: the folders stay writable.
- A `blocked` rule of the sandbox does not change the tree.

## Open points
Nothing was tried with a used installation.

## Doc updates
`SPEC.md`, `AGENTS.md`, `CHANGELOG.md`, the three scanner specifications, `docs/docs-watch/`, `docs/adding-a-scanner.md`, `docs/roadmap.md`, `docs/security-checks.md`.
