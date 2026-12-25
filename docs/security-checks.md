# Security checks

Record of the security checks: one per phase, and since [AI-0001](../change-specs/AI-0001-docs-foundation.md) one per change to what is read, shown, opened or exported (see [roadmap](roadmap.md), section 3). Each entry lists what was checked, how, and what remains open.

## AI-0016 – About window as a dialog (2026-12-25)

| Topic | Check | Result |
|---|---|---|
| Permissions | the main window may additionally call `open_app_link` (fixed list of three pages) and listen to events; it still may not send events. The separate window and its capability are gone | `capabilities/default.json` |
| Events | the backend sends only `about`, without data | code review of `about.rs` |
| Photo | bundled file, nothing is loaded; content security policy unchanged | code review |

## AI-0015 – About window and licenses (2026-12-24)

| Topic | Check | Result |
|---|---|---|
| Links | `open_app_link` takes a name from a fixed list of three pages, never an address | unit test in `about.rs` |
| New window | loads only the application's own page; its capability allows two commands and no access to scans, history or export | `capabilities/about.json` |
| License texts | shown as plain text, embedded at build time, nothing is loaded | code review; content security policy unchanged |
| Dependencies | none new in the application; `cargo-about` runs only during the release build, version pinned, without a token | `Cargo.lock`, `pnpm-lock.yaml` unchanged; review of `release.yml` |

Open: not tried on macOS and Windows.

## Scanner updates after the first docs check (2026-12-24)

| Topic | Check | Result |
|---|---|---|
| Claude Code: `sandbox.credentials` | only `preset` and the `path` and `mode` of `files` are used; `envVars` and `injectHosts` are not. The listed credential files are never opened, only their existence is checked | code review; fixture `sandbox-credentials` |
| Codex: `mcp_servers.<name>.identity` | the required command, arguments and URL are only compared and never output; regular expressions are not executed | code review; unit test `mcp_servers_must_match_the_managed_identity` |

## AI-0011 – Undocumented sources (2026-12-24)

| Topic | Check | Result |
|---|---|---|
| Nothing looks safer than it is | an undocumented source adds access but does not reduce it (app mode of Codex, sandbox of Mistral Vibe) | tests in `scanners/codex/mod.rs`; fixture `sandbox`; `access.test.ts` |
| Data read | no new files or keys | code review |
| Data shown | a new note for the sandbox, new texts for traces; no new values | review of the `expected.json` changes |
| Dependencies | none new | `Cargo.lock`, `pnpm-lock.yaml` unchanged |

Open: not tried with a used installation.

## AI-0008 – History and review question (2026-12-24)

| Topic | Check | Result |
|---|---|---|
| Writing a file | first file the GUI writes without a dialog: one fixed name in the app's data folder, written next to the old one and renamed; mode `0600` on Unix; the frontend passes no path | tests in `commands/history.rs` |
| Data kept | computed access only; no finding, value, position or message is stored, unknown fields are dropped | tests in `history.test.ts` and `commands/history.rs` |
| Damaged or newer history | reported, not overwritten; only the user can delete it | tests in `commands/history.rs`, `App.test.tsx` |
| Agent configuration | the new commands touch nothing but the history file | code review |
| Opening paths | unchanged: only paths of the last scan report; entries of earlier states offer no button to open them | tests in `App.test.tsx`; review of `open.rs` |
| Prompt to copy | contains only a cleaned path from the scan; copying needs a click and no additional permission | tests in `question.test.ts`, `App.test.tsx` |
| Dependencies | none new | `Cargo.lock`, `pnpm-lock.yaml` unchanged |

Tried with an invented configuration in a debug build on Linux: the first start saved a state, a second one without a change saved nothing, a removed folder added a state and appeared as gone.

Open: not tried on macOS and Windows, nor copying in the system web views. On Windows the file has the permissions of the user's profile.

## AI-0009 – Limits explained (2026-12-24)

| Topic | Check | Result |
|---|---|---|
| Opening web pages | new command `open_documentation` with its own permission; it takes a name from a fixed list, never an address, and opens a constant `https` address in the default browser | tests in `commands/docs.rs`, `App.test.tsx`; review of `capabilities/default.json` |
| Network | the application itself still loads nothing; the content security policy is unchanged | review of `tauri.conf.json` |
| Data shown | fixed texts only; nothing new is read or exported, and no address contains data of the scan | code review of `RightsDialog.tsx`, `SupportedAgents.tsx` |
| Dependencies | none new | `Cargo.lock`, `pnpm-lock.yaml` unchanged |

Open: the content of the linked pages is outside the inspector's control.

## AI-0006 – Short reasons in the GUI (2026-12-24)

| Topic | Check | Result |
|---|---|---|
| Every access is explained | each agent in the tree has at least one reason; every explanation key has a short text | tests over five fixtures and the whole catalog in `sources.test.ts` |
| Opening files | unchanged command `open_source_file` with the source path from the report | test in `App.test.tsx` |
| Rendering untrusted values | names, paths and values are React text or attributes (escaped) | code review |

## AI-0014 – Mistral Vibe restrictions (2026-12-24)

| Topic | Check | Result |
|---|---|---|
| Keys read | new: `enabled_agents`, `disabled_agents`, `tools.<file tool>.sensitive_patterns`; same files as before, patterns limited to 64 characters for policy names | code review; fixture `restrictions` |
| Nothing looks safer than it is | open cases of the documentation count as more access; the shell stays while one of its Windows names is on | fixtures `restrictions`, `windows-basic` |

## AI-0005 – Supported agents in the GUI (2026-12-24)

| Topic | Check | Result |
|---|---|---|
| Data shown | only the name and detection state from the existing report, and fixed texts; nothing new is read, opened or exported | code review of `SupportedAgents.tsx` |

## AI-0004 – Mistral Vibe scanner (2026-12-24)

| Topic | Check | Result |
|---|---|---|
| Files read | only the files in [mistral-vibe-scanner.md](mistral-vibe-scanner.md), section 3, through `read.rs`; the cached cloud settings are only checked for existence; `.env`, token files, logs and the history are never opened; no `std::fs`, `std::env` or `std::process` | code review of `scanners/mistral_vibe/`; fixture `mcp` with `.env` and a token file |
| Environment | `VIBE_HOME` is new in `CAPTURED_ENV_VARS`; it holds a path | code review of `context.rs` |
| Malformed and hostile files | same limits as for Codex; lists of folders are capped at 1,000 entries; tool patterns are limited to 64 characters because matching is recursive | code review; fixture `malformed` |
| Secrets in output | MCP `env`, `headers`, `url`, `auth` and `api_key_env` are never read into findings; command lines go through `redact_args` | fixtures `mcp`, `macos-managed` with invented secrets; `no_secret_from_any_fixture_appears_in_the_output`, `exports_contain_no_secrets_home_or_user_names` |
| Untrusted projects | configuration of untrusted folders is not evaluated, only named | fixtures `linux-basic`, `project-levels` |
| Nothing executed | `vibe` and MCP servers are never started | code review |
| Nothing hidden silently | every finding is in the tree, under *Whole computer* or under *Not in the tree* | test over all fixtures in `access.test.ts` |
| Dependencies | none new | `Cargo.lock`, `pnpm-lock.yaml` unchanged |

Open: not yet tried with a used installation; the sandbox rules were compared with the source only.

## AI-0003 – Access tree (2026-12-24)

| Topic | Check | Result |
|---|---|---|
| Data shown | the GUI computes the tree only from the redacted report it already received; nothing new is read, and the export is unchanged | code review of `src/access.ts` |
| Home directory | still not sent by the backend; derived from paths in the report and only used to shorten and group paths | code review |
| Opening paths | same two commands and backend checks; the frontend passes paths exactly as reported | code review of `LocationDetail.tsx`, `App.test.tsx` |
| Nothing hidden silently | every finding is in the tree, under *Whole computer* or under *Not in the tree* | test over 11 fixtures in `access.test.ts` |
| Rendering | no `dangerouslySetInnerHTML`, no new dependency, CSP unchanged | code review |

## Phase 8 – ChatGPT/Codex scanner (2026-11-03)

| Topic | Check | Result |
|---|---|---|
| Files read | the scanner reads only the files in [codex-scanner.md](codex-scanner.md), section 3, through `read.rs`; the MDM plist is only checked for existence; `auth.json`, sessions, logs, histories and databases are never opened; no `std::fs`, `std::env` or `std::process` outside tests | code review of `scanners/codex/`; unit test `mcp_secrets_and_app_state_extras_are_not_output` (with an `auth.json`) |
| App state | from `.codex-global-state.json` only project folders, chat folders, output folders and the app mode are kept; the parsed value is dropped right after | code review of `projects.rs`; fixture `macos-app` with an invented secret in another key |
| Malformed and hostile TOML | same limits as JSON (regular files, 16 MiB); parse errors name only line and reason, never the offending line; 200,000 levels of nested arrays and inline tables end in an error, not a stack overflow | `read.rs` tests `invalid_toml_becomes_a_diagnostic_without_the_line`, `deeply_nested_toml_does_not_overflow_the_stack`; fixture `malformed` |
| Secrets in output | MCP `env`, `env_vars`, `http_headers`, `env_http_headers`, `bearer_token_env_var`, `auth`, `oauth` and remote URLs are never read into findings; command lines go through `redact_args` | fixtures `macos-app`, `mcp` (`fixture-` secrets in `env`, headers, arguments, app state, `auth.json`); `no_secret_from_any_fixture_appears_in_the_output`; `exports_contain_no_secrets_home_or_user_names` for all Codex fixtures |
| Nothing executed | `codex` and MCP servers are never started; the version comes from the app's package manifest | code review |
| Dependencies | new: `toml` 1.1 without default features (MIT/Apache-2.0, with `toml_parser`, `toml_datetime`, `serde_spanned`, `winnow`); `async-executor` updated after a yank | `cargo deny check`, `pnpm audit` |

Open points, carried forward: anonymisation still covers only the home directory and user directories; a user name in another path (e.g. a `TMPDIR` such as `/tmp/alice`) stays in exports, as documented in [privacy.md](privacy.md), section 5. The app state file is undocumented and may change without notice (heuristic, at most medium confidence).

## Phase 7 – Full security review before the first public release (2026-11-01)

Basis: [threat-model.md](threat-model.md). All security-relevant code was reviewed again: `read.rs`, `redact.rs`, `export/anonymize.rs`, `src-tauri/src/commands/*`, capability and CSP, the frontend (rendering, clipboard, export dialog), both workflows.

| Topic | Check | Result |
|---|---|---|
| Untrusted files | `read.rs`: regular files only, size limits, session logs capped; no path from a configuration file is executed or written | unchanged since phase 4; time-of-check/time-of-use with named pipes accepted (threat model, section 5) |
| Output and exports | redaction pass, path privacy, id renumbering | acceptance test from phase 6 passes |
| IPC | seven commands, each with its own permission; no core or plugin permissions for the frontend; open and export commands take no trusted path from the frontend | review of `capabilities/default.json`, `commands/` |
| Frontend | no `dangerouslySetInnerHTML`, `eval` or remote content; strict CSP; no devtools in release builds | `grep` in `src/`, `tauri.conf.json` |
| Release workflow permissions | default `contents: read`; only the publish job writes, only for `v*` tags; the version check covers `Cargo.toml` and `package.json` | review of `release.yml` |
| Supply chain (changed) | **all actions pinned to commit SHAs**; **`persist-credentials: false`** on every checkout; **no dependency cache in release builds**; no third-party release action; `cargo deny` and `pnpm audit` pass | workflows |
| Signing and secrets | builds unsigned (maintainer decision for `0.x`, macOS ad hoc); no secrets besides `GITHUB_TOKEN`; no private keys in the repository | `release.yml`, `git grep` for key material |
| `SECURITY.md` | supported versions, unsigned builds and checksums, links to threat model and privacy | updated |

Open points, carried forward: signing and notarisation (`1.0.0`), heuristic redaction, anonymisation limited to user directories, TOCTOU in `read.rs` (all in [threat-model.md](threat-model.md), section 5).

## Phase 6 – Export and privacy (2026-11-01)

| Topic | Check | Result |
|---|---|---|
| Redaction of all output | `redact::redact_result` runs last in `scanner::run_one` over all free text (rules, raw values, message parameters, summary); covers CLI, GUI and exports. New: headers (`Authorization: Bearer …`, `X-Api-Key:`), multi-word arguments, secrets inside permission rules and diagnostics. Finding ids are hashed from the redacted rule | unit tests in `redact.rs`; fixture `secrets` with invented tokens in rules, sandbox exclusions and MCP arguments; `no_secret_from_any_fixture_appears_in_the_output` |
| Exports without secrets | every fixture × `full`/`home`/`anonymized` × JSON/Markdown: no word that `looks_like_secret`, apart from `<redacted>` | `exports_contain_no_secrets_home_or_user_names` |
| Path privacy | `home`: no home directory as a path of its own; `anonymized`: no own user name anywhere, including JSON pointers and Claude Code's dash-encoded project directories (found by this check); ids renumbered | same test; unit tests in `export/anonymize.rs` (macOS, Linux, Windows, case, both separators, prefix boundaries, `/dev/null` with user `dev`) |
| Writing exports | `export_scan` opens the save dialog in Rust; the frontend cannot choose or name a file to write. Only the content of the last scan is written | code review; frontend tests for options, cancel and error |
| Capabilities | one new command `export_scan` with its own permission; the dialog plugin gets no frontend permission | review of `capabilities/default.json` |
| Dependencies | `tauri-plugin-dialog` (MIT/Apache-2.0); `cargo deny check` and `pnpm audit` pass | `cargo deny check`, `pnpm audit` |

Open points, carried forward:

- Redaction stays heuristic (see [privacy.md](privacy.md), section 4): a secret without a recognisable format passed as a plain argument is not detected. Command lines are still shown, so that users can identify a server.
- Anonymisation covers the home directory and user directories; other personal names in paths and host names are kept (documented in privacy.md).

## Phase 5 – Tauri and GUI (2026-11-01)

| Topic | Check | Result |
|---|---|---|
| IPC commands | six read-only commands (architecture, section 8.1); none writes, deletes or changes configuration; `run_scan` takes no arguments and always scans the real system with the default scanners | code review of `src-tauri/src/commands/` |
| Capabilities | commands declared in `build.rs`, so each needs a permission; `capabilities/default.json` grants only these six to the window `main`, no `core:*` and no plugin permissions; the opener plugin is only called from Rust | review of `capabilities/default.json` and generated permissions |
| Opening paths | only paths of the stored report, exact comparison; revealing never runs anything; opening only for regular `.json`/`.md` files after resolving symlinks, otherwise reveal | unit tests in `commands/open.rs`: unreported path, `..` path, script, directory, missing file, symlink `*.json` → script |
| Content security policy | `default-src 'self'`, scripts only from the app, `connect-src` only IPC, `object-src`, `base-uri`, `form-action`, `frame-ancestors` `'none'`; `freezePrototype`; no remote URLs, no `withGlobalTauri` | review of `tauri.conf.json` |
| Rendering untrusted values | paths, rule patterns and other values from configuration files are rendered as React text (escaped); no `dangerouslySetInnerHTML`, no `eval` | code review (`grep` in `src/`) |
| No network | no updater, no remote content; the only frontend dependencies at runtime are React and `@tauri-apps/api` | review of `tauri.conf.json` and `package.json` |
| Secrets | the GUI shows only the report the core produced; redaction stays in the core (phase 4). "Copy finding as JSON" copies the same redacted finding | code review |
| Dependencies | `cargo deny check` passes. New licenses for Tauri: BSD-3-Clause, Zlib, Apache-2.0 WITH LLVM-exception, MPL-2.0 (unmodified Servo crates). `rust-version` raised to 1.88 so that `cargo update` can pick the fixed `quick-xml` and `time` (RUSTSEC-2026-0194, -0195, -0009). Four "unmaintained" advisories in Tauri's Linux tree (proc-macro-error, zvariant, zvariant_derive, zbus_names) have no safe upgrade and are ignored with a reason | `cargo deny check` |
| npm packages | `pnpm audit` passes; `minimatch` (GHSA-g3hv-75wg-m249, dev only via ESLint) lifted with an override; pnpm's minimum release age is kept | `pnpm audit` |

Open points, carried forward:

- `open_source_file` hands JSON and Markdown files to the default application of the system. What that application does with the file is outside the inspector's control.
- The ignored "unmaintained" advisories are re-checked when Tauri moves to GTK 4 bindings or zbus 6.
- The GUI is not bundled, signed or released yet (phase 7).

## Phase 4 – Claude Code scanner and CLI (2026-11-01)

| Topic | Check | Result |
|---|---|---|
| Reading untrusted files | all reads go through `read.rs`: regular files only (devices, pipes, sockets and directories are rejected after following symlinks), size limit 16 MiB, checked again after reading | tests for `/dev/zero`, directories, oversized and missing files |
| Session logs | at most the first 4 MiB are read; only `cwd` and `version` are deserialised, the rest of each line is dropped | test with extra fields; fixture `config-dir` |
| Malformed input | invalid and truncated JSON, wrong types, unknown keys, unparsable rules produce diagnostics, never a crash | fixture `malformed`; `serde_json` limits nesting depth, so deeply nested input cannot overflow the stack |
| Unbounded input | directory listings capped at 10,000 entries, session directories at 1,000, Git root search at 64 levels | code review |
| Secrets in output | `.claude.json`: only `projects` and `mcpServers` are kept, account data is dropped right after parsing. MCP `env`, `headers`, `headersHelper`, `oauth` and `url` are never output; `command` and `args` are redacted (token prefixes, long random strings, secret flags, `NAME_TOKEN=…` assignments, URLs with secret parameters) | fixture test `no_secret_from_any_fixture_appears_in_the_output` over all fixtures; unit tests in `redact.rs` |
| No changes to configuration | the scanner only opens files for reading; no write, rename or delete calls exist in `inspector-core` outside tests | code review (`grep` for `fs::write`, `remove`, `rename`, `OpenOptions`) |
| No program execution | `claude` and MCP server commands are never executed; the policy helper is only reported | code review (`grep` for `Command`) |
| No network | no networking code or dependency in the core or CLI | `cargo deny` dependency list, code review |
| Dependencies | `cargo deny check`: advisories, licenses, sources | passes |
| Release workflow | build jobs `contents: read`; only the publish job has `contents: write` and only for `v*` tags; uses `GITHUB_TOKEN` only; tag must match `Cargo.toml` version; checksums published | review of `release.yml`; see [release-process.md](release-process.md) |

Open points, carried forward:

- Redaction is heuristic. A secret without a recognisable format, passed as a plain positional argument, can still appear in a command line. The command line is shown so that users can identify the server; this trade-off is revisited in phase 6 (export).
- Error messages from the operating system (e.g. "permission denied") are passed through as message parameters; they contain the file path but no file contents.
- Release archives are not signed yet (phase 7).
