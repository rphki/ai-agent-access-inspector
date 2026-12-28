# AI Agent Access Inspector – Architecture

High-level map of the code, so you can find the right file without scanning the repository. For what the application does, see [SPEC.md](SPEC.md).

## 1. Overview

```text
┌──────────────────┐   ┌──────────────────┐
│  inspector-cli   │   │  src-tauri (GUI) │   inspector-gui + src/ (React)
└────────┬─────────┘   └────────┬─────────┘
         │                      │
         └──────────┬───────────┘
                    ▼
          ┌───────────────────┐
          │  inspector-core   │   no Tauri dependency
          │                   │
          │  context          │   ScanContext: system or fixture
          │  scanner          │   AgentScanner, run_scan, registry
          │  scanners/*       │   one module per agent
          │  model            │   Finding, Diagnostic, ScanReport, Message
          │  platform         │   operating system
          │  analysis         │   path analysis
          │  read             │   safe file reading (size limit, regular files only)
          │  redact           │   redaction of secret-looking values
          │  export           │   JSON, Markdown, path anonymisation
          └───────────────────┘
```

All logic lives in `inspector-core`. CLI and GUI are thin layers: they build a `ScanContext`, select scanners, call `run_scan` and present the `ScanReport`.

### Where to find what

| Path | Content |
|---|---|
| `crates/inspector-core/src/` | all logic, no Tauri dependency |
| ├ `context.rs`, `platform/` | `ScanContext`, captured environment variables, operating system |
| ├ `scanner.rs`, `scanners/mod.rs` | trait `AgentScanner`, `run_scan`; the registry |
| ├ `scanners/claude_code/`, `scanners/codex/`, `scanners/mistral_vibe/`, `scanners/demo.rs` | one scanner per agent |
| ├ `analysis/` | `path` (`TargetPath`), `resolve`, `pattern`, `fs`; `analyze` in `mod.rs` |
| ├ `model/` | findings, diagnostics, report; `message.rs` holds the English text catalog |
| ├ `read.rs`, `redact.rs` | safe reading, redaction of secrets |
| └ `export/` | JSON and `markdown.rs`; `anonymize.rs` for path privacy |
| `crates/inspector-core/tests/` | fixture tests `claude_code_fixtures.rs`, `codex_fixtures.rs`, `mistral_vibe_fixtures.rs` |
| `crates/inspector-cli/src/main.rs` | the CLI |
| `src-tauri/src/` | `lib.rs` (setup); `about.rs` (menu, links of the About window); `commands/` (`mod.rs`, `open.rs`, `docs.rs`, `history.rs`, `export.rs`) |
| `third-party/`, `about.toml`, `scripts/third-party-licenses.mjs` | list of third-party licenses, see [third-party/README.md](third-party/README.md) |
| `src-tauri/capabilities/`, `tauri.conf.json` | permissions, content security policy, bundling |
| `src/` | GUI: `App.tsx`, `About.tsx` (About window), `components/`, `access.ts` (access tree), `sources.ts` (reasons for access), `history.ts` (saved states and their differences), `question.ts` (review question), `api.ts`, `report.ts`, `i18n.tsx`, `locales/`, `types/report.ts` |
| `src/demo/backend.ts` | replaces the backend for `pnpm dev:demo` (GUI in the browser with fixture data) |
| `fixtures/<agent>/<case>/` | simulated systems with invented data and a reviewed `expected.json` |

## 2. Scan flow

1. **Build the context.** `ScanContext::from_system()` or `ScanContext::from_fixture(dir)`. The caller applies optional overrides (home directory, current project).
2. **Select scanners.** `default_scanners()` returns all scanners for real agents, `find_scanner(id)` a specific one, including the demo scanner.
3. **Scan.** `run_scan` calls `detect` for each scanner and `scan` only for detected agents. A crashing scanner is caught and reported as diagnostic `internal`.
4. **Analysis.** `analysis::analyze` runs over each scanner's findings: normalisation, disk checks, warnings, deduplication and relations (see section 5).
5. **Redaction.** `redact::redact_result` replaces secret-looking words in all free text of the result: rule patterns, values from configuration files, message parameters and summary values. It runs last in `run_one`, so no scanner can bypass it. Paths and ids are not changed; finding ids are computed from the redacted rule.
6. **Output.** The `ScanReport` is serialised (`export::json`, `export::markdown`) or handed to the GUI. Exports can first pass through `export::anonymize` (section 9).

## 3. Scanners

```rust
pub trait AgentScanner: Send + Sync {
    fn metadata(&self) -> ScannerMetadata;
    fn detect(&self, context: &ScanContext) -> DetectionResult;
    fn scan(&self, context: &ScanContext) -> ScanOutput;
}
```

- `scan` returns `ScanOutput` (findings, diagnostics, summary). `run_scan` adds metadata and detection result, so every scanner yields the same result structure.
- Scanners are stateless static values registered in `scanners/mod.rs`: `REAL` for real agents (`claude-code`, `codex`, `mistral-vibe`), `EXTRA` for scanners that only run when selected explicitly (`demo`).
- Scanners read files only through `read` (`read_json`, `read_toml`, `first_json_line`, `list_dir`): regular files only, at most 16 MiB, problems become diagnostics. Values that may carry secrets go through `redact` before they are put into a finding.
- The Claude Code scanner (`scanners/claude_code/`) is split into `mod.rs` (locations, reading, orchestration), `projects.rs` (project discovery, session logs, Git root), `settings.rs` (levels, permission rules, modes, sandbox, summary), `rules.rs` (rule syntax and anchors) and `mcp.rs` (MCP servers, approvals, policies). Its specification is [claude-code-scanner.md](docs/claude-code-scanner.md).
- The ChatGPT/Codex scanner (`scanners/codex/`) is split into `mod.rs` (locations, configuration layers, orchestration), `sandbox.rs` (sandbox mode, permission profiles, managed requirements), `projects.rs` (trusted projects, projects and chat folders of the app) and `mcp.rs` (MCP servers, plugins). Its specification is [codex-scanner.md](docs/codex-scanner.md). TOML is parsed into the same JSON value tree, so source positions stay JSON pointers.
- The Mistral Vibe scanner (`scanners/mistral_vibe/`) is split into `mod.rs` (locations, configuration layers, orchestration), `projects.rs` (working folders, trust, project configuration), `tools.rs` (approval policy, tool permissions, path rules, shell, sandbox) and `mcp.rs` (MCP servers). Its specification is [mistral-vibe-scanner.md](docs/mistral-vibe-scanner.md).
- How to add a scanner: [adding-a-scanner.md](docs/adding-a-scanner.md).
- Scanners read only through the `ScanContext`. They work with target paths and read files via `context.host_path(…)`, so that fixture scans can redirect them.
- Scanners do not normalise paths globally, do not deduplicate across scanners, export nothing and never change configuration.

## 4. Scan context

| Field | System scan | Fixture scan |
|---|---|---|
| `home_dir` | real home directory | `home` from `fixture.json` (absolute target path) |
| `current_dir` | only if given | `currentDir` from `fixture.json` (absolute target path) |
| `operating_system` | running system | from `fixture.json` |
| `env` | only the variables in `CAPTURED_ENV_VARS` | `env` from `fixture.json` |
| `system_root` | `None` | `<fixture>/system` |

All paths in the context are **target paths**: paths of the scanned system, which in a fixture scan is a simulated one. `host_path` maps a target path to the location to read on the machine running the inspector; `target_path` maps back (used for resolved symlinks). In a fixture scan, `/etc/claude-code` lives at `<fixture>/system/etc/claude-code` and `C:\Program Files\ClaudeCode` at `<fixture>/system/C/Program Files/ClaudeCode`. The home directory works the same way. This way Windows fixtures can be tested on macOS and Linux too.

Example `fixture.json`:

```json
{
  "operatingSystem": "linux",
  "home": "/home/alice",
  "currentDir": "/home/alice/project",
  "env": { "CLAUDE_CONFIG_DIR": "/srv/claude" }
}
```

Unknown fields in `fixture.json` are an error, so that typos in fixtures are noticed. `home` and `currentDir` must be absolute paths of the fixture's operating system.

## 5. Path analysis

`std::path` follows the rules of the host, but the scanned system may be a different one (a Windows fixture tested on Linux). The analysis therefore works on its own type, `analysis::path::TargetPath`, which follows the rules of the target operating system:

- Unix paths, Windows drive paths (`C:\…`), UNC shares (`\\server\share\…`) and verbatim paths (`\\?\C:\…`, `\\?\UNC\…`)
- lexical normalisation: `.` removed, `..` resolved (never above the root), separators unified, drive letters upper case
- rejected with an error: drive-relative paths (`C:foo`), paths without drive (`\foo`), incomplete UNC paths, device paths (`\\.\…`), invalid characters
- comparison ignores letter case on Windows and macOS (default filesystems are case-insensitive) and respects it on Linux

Building blocks for scanners:

| Module | Purpose |
|---|---|
| `resolve::expand_env` | `${VAR}` and `${VAR:-default}`; unset variables stay literal and are reported |
| `resolve::resolve_path` | `~`, `~/…` and relative paths to absolute target paths |
| `pattern::split_pattern` | splits a gitignore-style pattern into base path and kind (`exactPath`, `directory`, `glob`), detects `!` negation |
| `fs::inspect` | existence, kind and symlink target of a host path, reading metadata only |

`analyze` runs after every scanner and

1. normalises each finding's base path and display path,
2. checks the path on disk (through `host_path`) and fills `pathState`,
3. adds warnings: missing path (only for allow/ask findings; deny rules and observed paths that no longer exist are harmless and only shown in `pathState`), symlink pointing outside its parent directory, and for allow/ask findings the filesystem root, whole drives or shares, the home directory, ancestors of the home directory, credential locations (`~/.ssh`, `~/.aws`, …) and personal folders (`~/Documents`, …),
4. merges findings that say the same about the same location (same agent, subject, effect, access, status and kind; globs only if written identically); the merged sources go to `additionalSources`,
5. records containment (`contains`/`containedIn`) and marks allow/ask findings fully covered by a deny rule (`overriddenBy` plus a `conflictingRules` warning); glob denies and denies for a different access kind do not count,
6. sorts each finding's warnings by severity.

Limitations:

- Only the path itself is checked for being a symlink, not its parent directories.
- Unicode normalisation (NFC/NFD, relevant on macOS) is not applied when comparing paths.
- Case-insensitivity on macOS is assumed from the default filesystem; case-sensitive volumes are not detected.
- Symlink tests run on macOS and Linux only; creating symlinks on Windows requires special privileges.

## 6. Messages and internationalisation

The core emits every user-facing text as a `Message`: a stable key, named parameters and an English text rendered from `CATALOG` in `model/message.rs` (format: [findings-model.md](docs/findings-model.md), section 5).

- `Message::new(key)` looks the key up in the catalog; unknown keys fail a `debug_assert`, so tests catch them. `.arg(name, value)` fills `{name}` in the template.
- The catalog is sorted by key; tests check sorting, uniqueness and placeholder syntax.
- Only the GUI is translated (German and English). It uses the keys and treats the English catalog as the source for its translation files. The CLI is English only and prints `text`.
- Errors that only ever reach the CLI, such as an invalid fixture or an unknown scanner name, are plain English strings.

To add a text: add a `(key, template)` pair to `CATALOG` at its sorted position and use `Message::new(key)` with the matching `.arg(...)` calls. Then regenerate the GUI's English file (`UPDATE_EXPECT=1 cargo test -p inspector-core gui_catalog`) and add the German text to `src/locales/de.json` (section 8.3).

## 7. CLI

`crates/inspector-cli/src/main.rs` parses the arguments with `clap`, builds the `ScanContext` (system or fixture, with optional overrides), runs the scanners, applies the path privacy of section 9 and prints the report. Options and exit codes: [SPEC.md](SPEC.md#cli).

## 8. GUI

The desktop application consists of the crate `inspector-gui` (`src-tauri/`) and a React/TypeScript frontend (`src/`). It only ever scans the real system with the default scanners; fixtures and overrides remain CLI features.

### 8.1 Commands

`src-tauri/src/commands/` holds the only interface between frontend and core. `build.rs` declares the commands, so Tauri generates one permission per command; `capabilities/default.json` grants these to the main window, plus listening to events for the menu entry *About*, and nothing else (no other core permissions, no plugin permissions).

| Command | Does |
|---|---|
| `list_scanners` | metadata of all scanners and whether they run by default |
| `run_scan` | `ScanContext::from_system()` and `run_scan` on a blocking thread; stores the report with its end time and returns both |
| `get_scan_details` | the stored report, e.g. after a reload of the frontend |
| `get_app_info` | name, version, operating system |
| `open_path_in_file_manager` | shows a path in the file manager |
| `open_source_file` | opens a configuration file with its default application |
| `open_documentation` | opens a page of official documentation in the default browser |
| `open_app_link` | opens one of the three pages named in the About window |
| `set_menu_language` | shows the native menu in the language of the GUI |
| `export_scan` | renders the stored report as JSON or Markdown with the chosen path privacy, asks for the target file in a save dialog and writes it |
| `get_history`, `save_history`, `clear_history` | read, replace and delete the file with the access states |

`export_scan` takes the format, the path privacy and, for Markdown, the GUI's texts in its language. The save dialog (`tauri-plugin-dialog`) is opened from Rust; the frontend never names a file to write. The home directory needed for anonymisation is kept in the backend state and not sent to the frontend.

The history is one JSON file (`history.json`, `formatVersion` 1) in the app's local data directory. `commands/history.rs` accepts only the known fields, keeps the newest 100 states and replaces the file atomically; a file it does not understand is an error and stays as it is. When a state is saved is decided in the frontend, because only `access.ts` computes the access.

Errors reach the frontend as `{ kind, detail }`; the frontend translates `kind`, `detail` is a technical value (path, OS message).

### 8.2 Opening paths

The frontend is treated as untrusted. `commands/open.rs` only accepts paths that the stored report contains, compared exactly, without normalisation:

- `open_path_in_file_manager`: any location of the report (detection evidence, target base paths, symlink targets, source files). It only reveals; nothing is opened or run.
- `open_source_file`: only source files of findings and diagnostics. After resolving symlinks the target must be a regular file ending in `.json` or `.md`; anything else is only revealed. A source therefore cannot make the GUI start a program.

`open_documentation` takes a name from the list in `commands/docs.rs`, which holds the addresses. The frontend cannot pass an address. `open_app_link` does the same with the list in `about.rs`.

The About window is a dialog in the main window (`src/About.tsx`). The menu entry sends the event `about`, on which `App.tsx` shows it.

### 8.3 Frontend

- `src/api.ts` wraps `invoke`; `src/types/report.ts` mirrors the JSON format of [findings-model.md](docs/findings-model.md) by hand.
- `src/access.ts` computes the access tree from the findings: access per folder and agent, compression, and the findings that are not in the tree. `src/sources.ts` turns the findings behind an access into short lines with reason, origin and file; every explanation key of the core needs a text `ui.reason.*` (checked by a test). `src/report.ts` derives the states shown as banners. They contain no UI code. Reasons for the rules: [AI-0003](change-specs/AI-0003-access-tree.md).
- `src/history.ts` turns the access view into a state, compares two states and builds the view of a state. It compares the access per place and subject, including access from the nearest folder above, so that a folder that merely gets or loses its own entry is no change. Finding ids are not used: they contain list positions. Its types are mirrored in `commands/history.rs`. Reasons: [AI-0008](change-specs/AI-0008-access-history.md).
- `src/question.ts` decides below which warnings the review question appears and builds the prompt.
- `src/components/` holds the tree (`AccessTree`), the details (`LocationDetail`), the list of checked agents with the disclaimer (`SupportedAgents`), the explanation of the permissions (`RightsDialog`), the toolbar with its menu (`Toolbar`) and the dialogs.
- Translation (`src/i18n.tsx`): core messages are translated by key with their parameters inserted verbatim, falling back to the English text the core sent. `src/locales/en.json` is generated from `CATALOG` (test `gui_catalog_is_in_sync`); `de.json` and the GUI texts `ui.*.json` are maintained by hand. The language follows the system language and can be switched; the choice is kept in `localStorage`.
- The content security policy in `tauri.conf.json` allows only the app's own scripts and the IPC channel; there are no remote sources.

## 9. Export and path privacy

- `export::json` and `export::markdown::render` produce the two formats. Markdown texts are catalog keys `report.*`; `MarkdownOptions::translations` takes a table of texts by key (the GUI passes its language), otherwise English. JSON always carries keys, parameters and English texts.
- `export::anonymize::anonymize(report, home, privacy)` returns a copy with `PathPrivacy::Full` (unchanged), `Home` (the home directory becomes `~` where it is a whole path prefix) or `Anonymized` (additionally the name after `/Users/`, `/home/` and `\Users\` becomes `user`, other users `user2`, …). It rewrites every string of the serialised report, including message texts and JSON pointers (key by key). On Windows it ignores ASCII case and accepts both separators.
- Except for `Full`, finding ids are renumbered (`finding-1`, …) and `related` is updated, because the regular ids are hashes over paths.

## 10. Dependencies

| Crate | Dependencies |
|---|---|
| `inspector-core` | `serde`, `serde_json`, `toml` (without default features) |
| `inspector-cli` | `inspector-core`, `clap`, `serde_json` |
| `inspector-gui` | `inspector-core`, `tauri`, `tauri-plugin-dialog`, `tauri-plugin-opener`, `serde`, `serde_json` |

The frontend uses React, `@tauri-apps/api` and, for development only, Vite, TypeScript, ESLint, Vitest and React Testing Library (exact versions in `package.json`).

New dependencies in the core are added sparingly, because the core is embedded in both CLI and GUI and works locally with user data.

## 11. Build, checks and agent setup

- Toolchain, workspace, tests and CI: [onboarding.md](docs/onboarding.md). Releases: [release-process.md](docs/release-process.md).
- `.github/workflows/ci.yml` holds the checks, `codeql.yml` the security scan, `release.yml` calls both and builds the installers. When they run is defined in [AGENTS.md](AGENTS.md#checks-and-security).
- The version lives in the root `Cargo.toml` and in `package.json`.
- `AGENTS.md` is the only instruction file for coding agents. `.claude/settings.json` puts `cargo` on the `PATH` of Claude Code sessions, `.claude/launch.json` starts the GUI demo in the app's browser, `.claude/rules/` holds reminders for certain files, `.claude/skills/docs-watch/` the check of the vendors' documentation, explained in `change-scans/`, where its reports are.
- `scripts/local-checks.mjs` selects the local checks from the Git changes and remembers passed ones in the Git directory. `.githooks/` (activated by `pnpm install`) and the `Stop` hook in `.claude/settings.json` call it.
- `scripts/docs-watch.mjs` compares the vendors' documentation with the state recorded in [docs/docs-watch/](docs/docs-watch/README.md). It is a development tool; the application itself never uses the network. A scheduled agent runs it weekly, turns relevant differences into GitHub issues and keeps a report of each run in [change-scans/](change-scans/README.md).
