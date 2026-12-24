# AI-0004: Mistral Vibe scanner

- **Status:** Implemented
- **Type:** Feature

## Summary
Mistral Vibe is the third supported agent. Its folders, rules, shell access and MCP servers appear in the same tree as those of Claude Code and ChatGPT / Codex.

## Motivation
The tree is meant to show the access of all agents on a computer. Mistral Vibe keeps its configuration in readable, mostly documented TOML files, so it fits the existing scanner structure.

## Scope
- In: a scanner `mistral-vibe` for the local configuration, the texts in German and English, small changes to the tree.
- Out: Cursor / Grok Build; a new data model or export format; Vibe's plugins, hooks and agent files.

## Behaviour
See [SPEC.md](../SPEC.md#supported-agents) and the [scanner specification](../docs/mistral-vibe-scanner.md).

## Technical approach
`crates/inspector-core/src/scanners/mistral_vibe/` follows the structure of the Codex scanner: `mod.rs` (locations, layers), `projects.rs` (working folders, trust), `tools.rs` (approval policy, rules, shell, sandbox) and `mcp.rs`. Every working folder is evaluated with its own effective configuration.

In `src/access.ts`:

- An `ask` finding of Mistral Vibe is access, not a restriction, because its allow rules win over asking.
- A rule in `.vibe/config.toml` applies to working folders at or below its folder.
- Its shell and sandbox findings are treated like those of Claude Code.
- Patterns with Windows separators are shortened to the part with the wildcard, for all agents.

## Privacy and security
New files are read, see [security-checks.md](../docs/security-checks.md). Credentials, sessions, logs and histories are never opened.

## Decisions
- The behaviour is taken from the documentation and the source of version 3.2.9 and was compared with the program's own permission code, because its rules differ from what their names suggest: `accept-edits` overrides `never`, and `auto-approve` ignores deny rules.
- `smart-approve` counts as access without a prompt: a model decides, not the user.
- The experimental sandbox is evaluated with at most medium confidence.
- Rules that never match, or are ignored, are shown as not effective instead of being dropped.

## Acceptance criteria
- Fixtures for macOS, Windows and Linux produce the reviewed expectations.
- No invented secret of a fixture appears in the output or an export.
- Every finding of the fixtures is in exactly one place of the GUI.

## Open questions
- Not yet tried with a real, used installation. `local_projects.toml` is undocumented and known only from the source.

## Doc updates
`SPEC.md`, `ARCHITECTURE.md`, `README.md`, `AGENTS.md`, `CHANGELOG.md`, `.claude/rules/`, `docs/mistral-vibe-scanner.md` (new), `docs/privacy.md`, `docs/security-checks.md`, `docs/threat-model.md`, `docs/roadmap.md`, `docs/onboarding.md`, `docs/adding-a-scanner.md`.
