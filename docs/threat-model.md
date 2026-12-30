# Threat model

This document describes what the AI Agent Access Inspector protects, against whom, and how. It was written for the full security review before the first public release (phase 7) and is updated when a new scanner, command or distribution channel is added. Results of the per-phase checks are recorded in [security-checks.md](security-checks.md); privacy properties are described in [privacy.md](privacy.md).

## 1. System overview

```text
 configuration files ──read──▶ inspector-core ──report──▶ CLI (stdout)
 (untrusted input)             scanners, analysis,  └───▶ GUI backend (Tauri commands)
                               redaction, export              │ IPC (JSON)
                                                              ▼
                                                     GUI frontend (web view)
                                                              │ user action
                                                              ▼
                                       file manager / default app / export file
```

Releases are built by GitHub Actions from `main` and downloaded by users from GitHub Releases.

## 2. Assets

| Asset | Why it matters |
|---|---|
| Secrets in agent configuration (MCP `env`/`headers`, tokens in arguments or rules, account data in `~/.claude.json`, Codex `auth.json`, token files of Mistral Vibe) | disclosure gives access to external services |
| Paths and user names | reveal personal information, projects, the system layout |
| The user's system | the tool runs with the user's rights and must not become a way to run code or change files |
| Agent configuration | must never be changed (the tool's promise) |
| Integrity of released binaries | users run them with their rights |

## 3. Actors

- **Crafted configuration files:** a project folder from someone else (e.g. a cloned repository with `.claude/settings.json`, `.mcp.json`, `.codex/config.toml` or `.vibe/config.toml`) contains hostile values: huge files, deeply nested JSON, special files, symlinks, strings that try to look like paths or markup.
- **Hostile content in the frontend:** values from configuration files are displayed in the web view and could try to inject markup or scripts.
- **A local attacker with write access to the user's files.** Such an attacker already acts with the user's rights; the tool only must not make things worse (e.g. hang or run programs).
- **A compromised dependency or GitHub Action** in the build or release pipeline.
- **A person who receives a shared report** (export) and should not learn secrets or, if requested, the user's identity.

Out of scope: an attacker with administrator rights on the user's machine, side channels, and the security of the scanned agents themselves (reported to their vendors).

## 4. Trust boundaries, threats and mitigations

### 4.1 Configuration files → core

| Threat | Mitigation | Evidence |
|---|---|---|
| Resource exhaustion through huge files, devices (`/dev/zero`), pipes | all reads through `read.rs`: regular files only, 16 MiB limit checked before and after reading, session logs at most 4 MiB, directory listings capped | tests in `read.rs`; [security-checks.md](security-checks.md), phase 4 |
| Stack exhaustion through deeply nested JSON or TOML | `serde_json` and `toml` limit the nesting depth | fixture `malformed`; `read.rs` test `deeply_nested_toml_does_not_overflow_the_stack` |
| Crash on malformed input | scanners never fail as a whole; problems become diagnostics; a panicking scanner is caught in `scanner::run_one` | fixture `malformed`, `scanner.rs` tests |
| Running configured programs | `claude`, `codex`, `vibe`, MCP servers and policy helpers are never executed; no `std::process` use in the core | code review |
| Changing configuration | no write, rename or delete calls in `inspector-core` outside tests | code review |
| Symlinks pointing elsewhere | followed for reading but reported (`symlinkTarget`, warning `symlinkElsewhere`) | analysis tests |

### 4.2 Core → output (CLI, GUI, exports)

| Threat | Mitigation | Evidence |
|---|---|---|
| Secrets in output | only needed keys are read; `env`, `headers`, `oauth`, remote URLs never output; `redact::redact_result` redacts all free text as the last step of every scan; ids hashed from redacted values | fixture `secrets`, `no_secret_from_any_fixture_appears_in_the_output`, `exports_contain_no_secrets_home_or_user_names` |
| Identity in shared reports | path privacy `home` / `anonymized`, including JSON pointers and encoded project directories; ids renumbered | tests in `export/anonymize.rs`, same acceptance test |
| Redaction misses a secret | documented as heuristic; command lines stay visible on purpose so that users can identify servers | [privacy.md](privacy.md), section 4 |

### 4.3 Frontend ↔ GUI backend (IPC)

| Threat | Mitigation | Evidence |
|---|---|---|
| Script injection through displayed values | React renders values as text; no `dangerouslySetInnerHTML`, no `eval`; CSP `script-src 'self'`, no remote sources, `object-src 'none'`; `freezePrototype` | `tauri.conf.json`, code review of `src/` |
| A compromised frontend calls powerful APIs | the capability grants only the app's eleven commands; no core, file system, shell, dialog or opener permissions for the frontend | `capabilities/default.json`, generated permissions |
| Opening arbitrary paths or programs | open commands accept only paths from the last report (exact match); revealing never runs anything; opening only regular `.json`/`.md` files after resolving symlinks | tests in `commands/open.rs` |
| Opening arbitrary web pages | `open_documentation` accepts only names from a fixed list; the addresses are constants in the backend | tests in `commands/docs.rs` |
| Misuse of the history | the frontend passes only typed content, never a path; the backend writes one fixed file in the app's data folder, with at most 100 states and unknown fields dropped; the history does not widen which paths may be opened | tests in `commands/history.rs` |
| The history reveals paths and deleted projects | local file, on macOS and Linux readable only by the user; no configuration contents or credentials; can be deleted in the menu; described in [privacy.md](privacy.md), section 7 | tests in `commands/history.rs`, `history.test.ts` |
| Hostile text in a prompt the user copies to an agent | the path is the only text from the scan; quotation marks, line breaks and control characters are removed, its length is limited; MCP server names are left out; the user sees the prompt before copying it. A misleading folder name remains possible | tests in `question.test.ts` |
| Writing arbitrary files | `export_scan` takes no path; the save dialog is opened by the backend and the user picks the file | `commands/mod.rs` |

### 4.4 Build and release pipeline

| Threat | Mitigation | Evidence |
|---|---|---|
| Vulnerable or malicious dependency | `cargo deny` (advisories, licenses, sources: crates.io only) locally when dependencies change, in CI on every Dependabot update, weekly and before every release; `pnpm audit`; Dependabot; exact versions in `package.json`; lockfiles with `--locked` / `--frozen-lockfile`; pnpm does not run install scripts of dependencies unless allowed; pnpm's minimum release age for new versions | `ci.yml`, `deny.toml` |
| A moved or compromised action tag | all actions pinned to commit SHAs; no third-party release action | workflows |
| Token misuse | workflows default to `contents: read`; only the draft job has `contents: write`, only for a new version; publishing is a manual step; `persist-credentials: false` on checkouts; CI runs on `pull_request`, never `pull_request_target`; no secrets besides `GITHUB_TOKEN` | workflows, [release-process.md](release-process.md) |
| Cache poisoning | release builds use no dependency or build cache | `release.yml` |
| Tampered downloads | `SHA256SUMS` in every release; the macOS app is signed and notarized; for the other files, checksums prove integrity but not origin | [release-process.md](release-process.md) |

## 5. Open points and accepted risks

- **Unsigned Windows installer and command line tool:** users must bypass SmartScreen, or Gatekeeper for the command line tool. Mitigated by checksums and documentation; signing the Windows installer is planned (roadmap, section 4).
- **Time-of-check/time-of-use in `read.rs`:** a file can be replaced by a named pipe between the regular-file check and opening it, which would block that scan. This needs write access to the user's configuration directories (an attacker who already has the user's rights) and causes no disclosure; accepted.
- **Heuristic redaction** (see 4.2) and **anonymisation limited to user directories** ([privacy.md](privacy.md), section 5).
- **Opening configuration files** hands them to the system's default application for `.json`/`.md`; what that application does is outside the tool's control.
- **`style-src 'unsafe-inline'`** in the CSP: allows inline styles (needed by the web view's own styling); scripts remain restricted to the app.
