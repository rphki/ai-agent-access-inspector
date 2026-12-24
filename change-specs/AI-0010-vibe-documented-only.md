# AI-0010: Mistral Vibe: documented settings only

- **Status:** Implemented
- **Type:** Change

## Summary
The Mistral Vibe scanner no longer evaluates settings that Mistral's documentation does not describe.

## Motivation
The project supports documented behaviour only. AI-0004 also used the source code of Vibe 3.2.9, and the first docs check found settings that exist only there ([issue 36](https://github.com/rphki/ai-agent-access-inspector/issues/36), point 4).

## Scope
- Removed: the experimental sandbox (`experimental_enable_sandbox`, `sandbox.*`), the app's project list `local_projects.toml`, `cwd` of MCP servers, and rules in the form `vibe-path…`, which now become a diagnostic.
- Kept, because the documentation does describe them: [`bypass_tool_permissions`](https://docs.mistral.ai/vibe/code/cli/configuration-reference) and [`managed_config_cache.json`](https://docs.mistral.ai/vibe/code/cli/admin-config), of which only the existence is checked.
- Out: the other points of issue 36, including the names of the shell tools on Windows.

## Decisions
- All pages about Vibe, administration and troubleshooting in the documentation's index were searched for each name, not only the watched ones.
- Undocumented grants are named in a diagnostic, so that they do not disappear silently.

## Acceptance criteria
- No undocumented setting from the scope above changes a finding.
- `docs/docs-watch/mistral-vibe.json` lists only what is still open.

## Doc updates
`docs/mistral-vibe-scanner.md`, `SPEC.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `docs/privacy.md`, `docs/roadmap.md`, `docs/security-checks.md`, `docs/docs-watch/mistral-vibe.json`.
