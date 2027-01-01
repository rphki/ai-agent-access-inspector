# Changelog

All notable changes are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versioning follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- The Windows installer is signed, also that of 0.7.3 afterwards

### Removed

- The command line tool `ai-agent-access-inspector`. Version 0.7.3 is the last one with it. Reports are still available in the application with *Export …*

## [0.7.3] - 2026-12-30

Version 0.7.2 was not released, because its build failed.

### Added

- The weekly check of the vendors' documentation is visible in the repository: [change-scans/](change-scans/README.md) explains it and holds a report of each run
- Every release also contains the installers under names without the version, so that links to the latest version stay valid
- The macOS app is signed and notarized by Apple, so it starts without a detour through the system settings. The Windows installer is not signed yet

### Changed

- GUI: the About window uses slightly smaller, softer text and orange links

### Security

- Updated `zbus` and `zvariant`, which the Linux app uses for D-Bus, because of known denial-of-service vulnerabilities (RUSTSEC-2026-0724, RUSTSEC-2026-0740, RUSTSEC-2026-0741)

## [0.7.1] - 2026-12-25

### Changed

- GUI: the About window is a dialog in the main window, with a new layout, new texts and a photo of the author. Esc or a click beside it closes it
- GUI: the area *Checked agents* can be collapsed to one line, which is remembered. It links to the About window; the line *An overview, not a guarantee* is now only in *What is checked?*
- The photo (`src/photo/`) is excluded from the Apache-2.0 license: Copyright Johanna Soll, all rights reserved; forks must remove it

## [0.7.0] - 2026-12-24

### Added

- GUI: a history of the access. A new state is saved locally whenever a scan differs from the last one; dots mark what was added or removed, earlier states can be browsed, and the menu deletes them. Until now the GUI kept nothing between starts
- GUI: below warnings about wide access, *Do you need this?* offers a prompt with which you can ask the agent how to limit it, and a link to its documentation
- GUI: a disclaimer (*An overview, not a guarantee*) and *How reliable are the permissions?*, which explains rules, sandbox and containers for each agent and how to isolate an agent with Docker Sandboxes. Links open the official documentation in the browser
- Scanner for Mistral Vibe: configuration levels, approval policy (also as restricted by `enabled_agents` and `disabled_agents`), sensitive file patterns, path rules, trusted folders and projects, shell access, the experimental sandbox and MCP servers. Rules that Mistral Vibe ignores or that never match are marked
- GUI: an About window on all systems, in the application menu on macOS and in a new *Help* menu on Windows and Linux, with links to the repository and the author
- Every release contains the licenses of all third-party libraries: in the About window and as `THIRD-PARTY-LICENSES.txt` in the CLI archives. The build stops if a license is not approved

### Changed

- New GUI: one compressed tree of all folders with access for all agents, details only for the selected folder, access that is not limited to a folder under "Whole computer". Diagnostics, agent summaries, the export and findings without a folder are in a menu
- GUI: clicking an agent shows in its row why it has access, in a few words with who set it and the file; the full explanation and position are in tooltips. MCP servers with access to the whole computer share one row, and *Not in the tree* uses the same short lines
- CI: pull requests and pushes no longer start checks on GitHub, except Dependabot pull requests, which are checked on Ubuntu; audits run weekly, and the platforms can be selected in a manual run
- CodeQL runs weekly, before a release and on demand instead of on every pull request and push
- Releases are only built after the full checks (format, Clippy, tests, frontend, audits) have passed on macOS, Windows and Linux
- `AGENTS.md` is the only instruction file for coding agents and replaces `CLAUDE.md`
- GUI: a list below the tree shows every supported agent as found or not found; *What is checked?* explains what is covered and what is not
- Documentation: `README.md` and `SPEC.md` say which agents are in scope and which are not
- Documentation: new `SPEC.md` (what the application does today) and `change-specs/`, `ARCHITECTURE.md` moved to the root and updated, roadmap shortened
- Development: the skill `docs-watch` compares the vendors' documentation with the scanners and writes an issue about what must be implemented
- Development: `pnpm check:changes` runs the local checks that match a change; Git hooks and a Claude Code hook call it
- Undocumented sources no longer make access look smaller: what Mistral Vibe's experimental sandbox blocks is only a note, and a lower permission mode in the ChatGPT app does not override the configuration
- Folders in which an agent merely worked are described as "used here", a trace and not a permanent permission

### Fixed

- ChatGPT / Codex: permission profiles defined by an administrator are evaluated, and a managed list of allowed profiles replaces `sandbox_mode`. Until now the app could show full access although it was not allowed
- ChatGPT / Codex: `features.prefer_mxc` and the managed Windows sandbox settings, the identity of allowed MCP servers and `allow_local = false` are evaluated
- Claude Code: without a configured permission mode, the app assumed that Claude Code asks before it acts. It now shows `auto`, the mode in which current versions start in a terminal and in VS Code
- Claude Code: `disableAutoMode` is also recognised at the top level; `blockWritesOutsideWorkingDirectories`, `denyInsteadOfPrompting`, `sandbox.filesystem.ask`, `sandbox.credentials`, `sandbox.allowAppleEvents` and `sandbox.filesystem.allowManagedReadPathsOnly` are evaluated
- Claude Code: commands in the sandbox count as asking first unless `autoAllowBashIfSandboxed` is on, and credentials the sandbox hides by default are named
- ChatGPT / Codex: *Full access* selected in the app was missing from the findings if every folder of the app was also listed in `config.toml`
- ChatGPT / Codex: folders of the app were shown as read-only if no permission mode was selected; the app's documented default can write there

### Removed

- AppImage and MSI are no longer offered, because they contain parts under the LGPL and the MS-RL. The `.deb` and the Windows installer remain
- GUI: results table with its filters, and copying a path or finding. The JSON export still contains all fields

## [0.6.0] - 2026-11-03

### Added

- Scanner for ChatGPT / Codex (the ChatGPT desktop app and the Codex CLI, which share `~/.codex`): configuration levels and `requirements.toml`, sandbox mode and permission profiles, writable folders, temporary directories, protected folders, the permission mode selected in the app, projects and chat folders from the app's state, MCP servers and hints for plugins such as computer use
- TOML configuration files are read with the same limits as JSON; a new diagnostic for invalid TOML names only the line and the reason
- GUI demo mode with ChatGPT / Codex data

### Changed

- MCP server rows in the GUI name their agent, e.g. "Claude Code · MCP server files"

- The application icon (`src-tauri/icons/`) is excluded from the Apache-2.0 license: Copyright Raphael Kirchner, all rights reserved; forks must use their own icon. New files `NOTICE` and `src-tauri/icons/LICENSE`; copyright line in the bundle metadata and the macOS About panel updated

## [0.5.0] - 2026-11-02

### Changed

- New application icon: magnifying glass over a folder labelled "AI"
- GUI colour scheme: orange as the highlight colour, blue only for focus, info banners and low severity; neutral greys
- macOS About panel: copyright "Raphael Kirchner" on two lines, version shown once
- Known projects and additional directories have access `readWrite` instead of `read`: Claude Code can write there, with a prompt in the default mode
- GUI results list: access and confidence columns and the access filter removed (both values still shown in the detail view)
- GUI filters: "Existing paths only" replaced by "Hide missing paths", on by default; findings without a checked path (shell, MCP servers) stay visible
- GUI filters: collapsed to one line by default; when expanded, drop-downs on the first line, checkboxes and reset on the second
- GUI results list: missing paths are listed last, marked with a ghost icon and cannot be selected
- GUI overview: agent boxes collapsed to one line, expandable by click
- GUI overview: no "Scan completed" banner after a successful scan; banners only for problems
- GUI overview: "Overview" heading removed; last scan, findings and warnings in the top line next to the actions
- GUI header: new tagline "Shows what installed AI agents may access according to their configuration."; version removed (it is in the About panel)

## [0.4.0] - 2026-11-01

First release of the desktop application, for macOS, Windows and Linux. Pre-release; builds are not signed yet (see the README for how to open them). Versions 0.2.0 (GUI) and 0.3.0 (export) were not released separately; their content is part of this release.

### Added

- Desktop application (Tauri 2, React, TypeScript): main view with detected agents, last scan, counts and configuration summary; results list with filters (agent, status, effect, access, scope, warnings only, existing paths only); detail view with path, rule, source and position, explanation, confidence, path state, warnings and related findings; actions to show a folder, open a configuration file, copy the path and copy the finding as JSON
- German and English GUI, following the system language and switchable; the English texts are generated from the core catalog
- Export of reports as JSON or Markdown from the GUI (save dialog) with path privacy: full paths, home directory as `~`, or anonymised user names; Markdown in the GUI language
- CLI option `scan --paths full|home|anonymized`
- Redaction of secrets in all output: permission rules, values from configuration files, message parameters, HTTP authentication headers
- Release builds of the GUI: macOS universal `.dmg`, Windows `-setup.exe` and `.msi`, Linux `.AppImage` and `.deb`, with checksums
- Documentation: privacy, threat model, contributing guide, guide for adding a scanner, issue templates; README with screenshots and installation notes
- Frontend checks in CI (type check, ESLint, Vitest, build, `pnpm audit`); Dependabot for npm

### Changed

- Minimum Rust version raised to 1.88, so that dependency updates with security fixes can be used
- GitHub Actions are pinned to commit SHAs; release builds use no caches

### Security

- Paths are only opened if the last scan reported them, and only JSON and Markdown files are handed to their default application; exports are written only to the file chosen in the save dialog

## [0.1.0] - 2026-11-01

First release: a command line tool that shows which folders Claude Code can access according to its configuration. Pre-release; builds are not signed yet.

### Added

- Claude Code scanner: managed settings (including drop-ins), user, project and local settings; permission rules with all four path anchors; additional directories; permission modes; sandbox; MCP servers on all levels with approvals and allow/deny policies; known projects from `.claude.json` and session logs; summary per agent
- Path analysis: target paths for Unix, Windows drives and UNC shares, `~` and `${VAR}` resolution, pattern base paths, existence and symlink checks, warnings for broad and sensitive grants, deduplication, containment and deny-rule conflicts
- CLI `ai-agent-access-inspector` with `scan` (JSON and Markdown output, `--agent`, `--home`, `--cwd`, `--fixture`, `--verbose`) and `list-scanners`
- Data model for findings, diagnostics and scan reports with JSON serialization; message keys with an English catalog as groundwork for a translated GUI
- Safe file reading (regular files only, size limits) and redaction of secret-looking values
- Demo scanner with fixed example findings
- Fixtures for macOS, Linux, Windows and malformed input with expected results
- CI on macOS, Windows and Linux with format check, Clippy, tests and `cargo deny`; weekly run; Dependabot
- Release workflow for CLI archives (macOS, Linux, Windows) with checksums
- Documentation: roadmap, architecture, data model, Claude Code scanner specification, onboarding, release process, security checks, `SECURITY.md`

[Unreleased]: https://github.com/rphki/ai-agent-access-inspector/compare/v0.7.1...HEAD
[0.7.1]: https://github.com/rphki/ai-agent-access-inspector/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/rphki/ai-agent-access-inspector/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/rphki/ai-agent-access-inspector/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/rphki/ai-agent-access-inspector/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/rphki/ai-agent-access-inspector/compare/v0.1.0...v0.4.0
[0.1.0]: https://github.com/rphki/ai-agent-access-inspector/releases/tag/v0.1.0
