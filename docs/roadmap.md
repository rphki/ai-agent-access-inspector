# Roadmap

Goals, decisions, versions, status and open items. What the application does today is in [SPEC.md](../SPEC.md), how it is built in [ARCHITECTURE.md](../ARCHITECTURE.md). Changes are planned as [change specs](../change-specs/README.md).

The detailed plan of phases 0 to 8 is in the [roadmap of `v0.6.0`](https://github.com/rphki/ai-agent-access-inspector/blob/v0.6.0/docs/roadmap.md); the original plan in [`plan-initial.md`](plan-initial.md) (German) is of historical interest only.

## 1. Goal

A local, cross-platform application shows which folders local AI agents are granted or can potentially reach, according to their configuration, project files and detectable settings. It explains every finding and distinguishes between configured and merely potential access. New agents are added as independent scanners.

## 2. Decisions

| Topic | Decision |
|---|---|
| Repository | public GitHub repository [`rphki/ai-agent-access-inspector`](https://github.com/rphki/ai-agent-access-inspector) |
| License | Apache-2.0; application icon all rights reserved (`src-tauri/icons/LICENSE`), also the photo in the About window (`src/photo/LICENSE`) |
| Technology | Rust core, Tauri 2, React with TypeScript, Vite, pnpm; end-to-end tests are not planned yet |
| Project structure | Cargo workspace with separate crates for core and Tauri; the command line tool was removed because nobody used it (decided 2026-12-30, [AI-0028](../change-specs/AI-0028-remove-cli.md)) |
| Supported formats | only the currently documented configuration format of an agent; older formats are not specifically evaluated but never cause an abort |
| Agents in scope | standalone local agents whose permissions are in readable configuration files; editors with built-in agents, such as Cursor, are out of scope (decided 2026-12-24), because it is not documented where they store settings such as running without prompts |
| Instruction files of agents | files such as `CLAUDE.md` are not treated as folder grants |
| Language | English for documentation, code and commits |
| Internationalisation | the GUI is translated (German and English). The core emits user-facing texts as message keys with parameters plus an English default text |
| Security | see section 3 |
| ChatGPT/Codex | one scanner `codex` (display name "ChatGPT / Codex") for the ChatGPT desktop app (bundle ID `com.openai.codex`) and the Codex CLI, because both share `~/.codex`; the chat side of ChatGPT (connectors, uploads) is configured server-side and out of scope |
| Codex plugins | enabled plugins (e.g. computer use, browser) are only detected and reported as a heuristic hint; their permissions are not evaluated |
| Codex app state | `.codex-global-state.json` is read heuristically, only the keys holding project folders and the permission mode selected in the app (decided 2026-11-03), with at most medium confidence |
| Mistral Vibe | one scanner `mistral-vibe` for the local agent (decided 2026-12-24, [AI-0004](../change-specs/AI-0004-mistral-vibe-scanner.md)); the experimental sandbox and the undocumented `local_projects.toml` get at most medium confidence |
| Undocumented sources | kept and marked; they may add access but never make it look smaller (decided 2026-12-24, [AI-0011](../change-specs/AI-0011-undocumented-sources.md)) |
| Third-party licenses | shipped with every release; only approved licenses; no AppImage (LGPL) and no MSI (MS-RL) (decided 2026-12-24, [AI-0015](../change-specs/AI-0015-about-licenses.md)) |
| CI | pull requests start no checks, except those from Dependabot; full checks on all platforms before every release (decided 2026-12-22, see [AGENTS.md](../AGENTS.md#checks-and-security)) |
| Working method | change specs instead of phases, `AGENTS.md` as the only instruction file (decided 2026-12-22, [AI-0001](../change-specs/AI-0001-docs-foundation.md)) |

## 3. Security work

1. **Automated checks:** dependency audits (`cargo deny`, `pnpm audit`) and CodeQL, see [AGENTS.md](../AGENTS.md#checks-and-security).
2. **Security check per change:** a change to what is read, shown, opened or exported is only done when its check is recorded in [security-checks.md](security-checks.md).
3. **Full review:** done before the first public release, see [threat-model.md](threat-model.md). Repeat it before `1.0.0`.

## 4. Versions

| Version | Content |
|---|---|
| `0.1.0` | CLI core and Claude Code scanner |
| `0.2.0` | first Tauri GUI |
| `0.3.0` | exports and improved path analysis |
| `0.4.0` | cross-platform GitHub releases of the GUI |
| `0.5.0` | GUI polish (icon, colour scheme, compact overview) |
| `0.6.0` | ChatGPT/Codex scanner |
| `0.7.0` | compressed access tree, history of the access, Mistral Vibe scanner, About window and third-party licenses |
| `0.7.1` | new About window, collapsible list of checked agents |
| `0.7.3` | signed and notarized macOS app |
| later | Claude Desktop scanner |
| `1.0.0` | stable data structure, signed Windows installer, documented extension interface |

Until `1.0.0` the scanner interface and export format may change incompatibly.

### Before `1.0.0`

- **Signing:** a Windows code signing certificate. The macOS app is already signed and notarized. Certificates only as GitHub secrets, never private keys in the repository.
- **Manual platform tests:** macOS on Apple Silicon, Windows 11, Ubuntu LTS; paths with spaces, umlauts and Unicode, very long paths, network drives or mounted volumes.

### Ideas

- further export formats: CSV, a machine-readable security report

What is deliberately not planned is in [SPEC.md](../SPEC.md#out-of-scope).

## 5. Open items

- `rust-version` in `Cargo.toml` was raised to `1.88` in phase 5, because the lower value kept `cargo update` from picking security fixes (see [security checks](security-checks.md)). It is still not verified in CI. Decide whether to drop the field or verify it with a CI job.
- The platform selection in manual CI runs, the checks before a release and `codeql.yml` have not run on GitHub yet. Check CodeQL after its first weekly run and the others at the next release.
- The docs check ([AI-0007](../change-specs/AI-0007-docs-watch.md)) runs weekly since 2026-12-24. If it is switched off, remove the sentence about regular checks from the disclaimer ([AI-0009](../change-specs/AI-0009-limits-explained.md)).
- Phase 7: acceptance by installing a release build, and a check by an outside person.

## 6. Status

| Phase | Status |
|---|---|
| 0 – Foundation | completed |
| 1 – Claude Code research | completed ([specification](claude-code-scanner.md)) |
| 2 – Data model | completed ([data model](findings-model.md)) |
| 3 – Path analysis | completed |
| 3.5 – Message keys and security groundwork | completed |
| 4 – Claude Code scanner and CLI | completed, released with `v0.1.0` ([security check](security-checks.md)) |
| 5 – Tauri and GUI | accepted 2026-11-01, released with `v0.4.0` ([security check](security-checks.md)) |
| 6 – Export and privacy | accepted 2026-11-01, released with `v0.4.0` ([security check](security-checks.md)) |
| 7 – Releases and publication | `v0.4.0` released 2026-11-01 as pre-release ([full security review](security-checks.md), [threat model](threat-model.md)); open points in section 5 |
| 8 – ChatGPT/Codex scanner | accepted 2026-11-03, released with `v0.6.0` ([specification](codex-scanner.md), [security check](security-checks.md)) |

Later changes are tracked by the status in their [change spec](../change-specs/README.md).
