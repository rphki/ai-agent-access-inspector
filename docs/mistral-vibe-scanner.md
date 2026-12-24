# Specification: Mistral Vibe scanner

This document defines which files the Mistral Vibe scanner reads, which keys it evaluates and how it translates them into findings. Changes: [AI-0004](../change-specs/AI-0004-mistral-vibe-scanner.md), [AI-0010](../change-specs/AI-0010-vibe-documented-only.md).

## 1. Status and scope

| | |
|---|---|
| Research date | 2026-12-24 |
| Version examined | Mistral Vibe 3.2.9: documentation, source ([mistralai/mistral-vibe](https://github.com/mistralai/mistral-vibe), commit `41cad90`) and its permission code run with test configurations |
| Local installation examined | none in use |
| Supported format | only the current one |
| Scanner ID and display name | `mistral-vibe`, "Mistral Vibe" |
| Implementation | `crates/inspector-core/src/scanners/mistral_vibe/` |

Out of scope: Mistral's chat (Le Chat) and its connectors.

Sources: [overview](https://docs.mistral.ai/vibe/code/overview), [configuration](https://docs.mistral.ai/vibe/code/cli/configuration), [approvals and permissions](https://docs.mistral.ai/vibe/code/safety-approvals-permissions).

Only documented settings are evaluated. Version 3.2.9 of the source was used to check how documented settings interact, not to find further ones. What the documentation does not describe is listed in section 11.

## 2. How Vibe controls file access

1. **Working folder.** File tools work in the folder Vibe is started in. Outside of it they ask, or refuse with `outside_workdir = "deny"`.
2. **Approval policy.** `ask`, `accept-edits` (default), `smart-approve` or `auto-approve`.
3. **Tool permission.** `always`, `ask` or `never` per tool. Defaults: `read_file` `always`; `write_file`, `edit` and `bash` `ask`.
4. **Path rules.** `allowlist` and `denylist` per file tool.
5. **Shell.** Commands run with the user's rights and without a sandbox. Simple read-only commands in the working folder run without a prompt.
6. **Trust.** It decides only whether a `.vibe/config.toml` is loaded. Vibe also works in untrusted folders.
7. **MCP servers** are plain child processes with the user's rights.

What is easy to misread:

- `accept-edits` allows `write_file` and `edit` in the working folder even if the user or project configuration sets them to `ask` or `never`. Only the managed configuration is stronger.
- `auto-approve` allows everything everywhere. `never`, `denylist` and `outside_workdir = "deny"` have no effect; only disabled tools stay off.
- With `smart-approve` a model decides about every call that would otherwise ask.

## 3. Configuration locations

Vibe's home is `$VIBE_HOME`, default `~/.vibe`.

| Level | Path | Scope | Classification |
|---|---|---|---|
| User | `config.toml` in Vibe's home | `User` | documented |
| User, fragments | `config.d/*.toml` in Vibe's home, without hidden files; below `config.toml`, a later name wins | `User` | documented |
| Project | the closest `.vibe/config.toml` at or above the working folder, up to but excluding the folder that contains Vibe's home; only if the folder of the file is trusted | `Project` | documented |
| Managed | `managed_config.toml` in `/Library/Application Support/MistralVibe/` (macOS), `/etc/mistral-vibe/` (Linux), `%ProgramData%\MistralVibe\` (Windows) | `Managed` | documented |
| Trust | `trusted_folders.toml` in Vibe's home | `User` | documented |

`managed_config_cache.json` in Vibe's home holds an organisation's settings from the cloud. It is only **detected** (diagnostic), not read.

Never read: `.env`, `oidc_tokens*.json`, `mcp_oauth_tokens.json`, `auth_mechanism.json`, `logs/`, `vibehistory`, other caches.

## 4. Evaluated keys

| Key | Use |
|---|---|
| `default_approval_policy` | approval policy |
| `default_agent` | names a policy: counts as the policy of its file. `plan`: policy `ask` if none is set. Another name: diagnostic, the agent is not evaluated |
| `bypass_tool_permissions` | same as `auto-approve` |
| `enable_auto_approve` | `false` turns off `auto-approve` (becomes `accept-edits`) and the bypass |
| `outside_workdir`, `tools.<tool>.outside_workdir` | access outside the working folder |
| `enabled_tools`, `disabled_tools` | tools that are off; `*` and `?` are evaluated, `re:` patterns become a diagnostic |
| `tools.<tool>.permission` | permission of `read_file`, `write_file`, `edit` and the shell tools (`bash`; on Windows also `powershell`, `git_bash`) |
| `tools.<file tool>.allowlist`, `.allowlist_extra`, `.denylist` | path rules |
| `enable_mcp` | `false`: no MCP servers |
| `mcp_servers[]`: `name`, `transport`, `command`, `args`, `disabled` | MCP servers |

From `trusted_folders.toml` only `trusted` and `untrusted` are read.

## 5. Precedence and merging

Managed, then project, then `config.toml`, then `config.d/`. The highest value wins, with these exceptions:

- `disabled_tools` of all files are added up.
- `allowlist_extra` adds to the lists below it; `allowlist` replaces them.
- `denylist` is replaced, so a project's list removes the user's rules for that project (diagnostic).
- `mcp_servers` are joined by name; the higher entry replaces the lower one completely.
- For folders, the decision for the closest folder in `trusted_folders.toml` counts.

## 6. Path rules

Vibe compares a rule with the full path of the file. Deny rules win over allow rules.

| Rule | As allow rule | As deny rule |
|---|---|---|
| `/data/*`, `/data/**` | files directly in the folder (`Glob`) | everything below (`Directory`) |
| `/data/file.txt` | this file | this file |
| `*.pem`, `**/x` | anywhere (`Glob` without a folder) | same |
| `~/data/*`, `data/*`, `/data` (a folder) | never matches | never matches |

Rules that start with `vibe-path` are how Vibe saves "always allow". Their form is not documented, so they become a diagnostic and no finding.

A rule that never matches gets the warning "not effective" (`ruleNeverMatches`), as do deny rules under `auto-approve` (`overriddenByHigherScope`). A deny rule that covers only one of `write_file` and `edit` does not protect the files and becomes a diagnostic instead of a finding.

## 7. Working folders and findings

Working folders are the entries of `trusted_folders.toml` and the current directory of the scan. Each one is evaluated with the project configuration that applies there.

| Source | Subject | Access and effect | Status | Confidence |
|---|---|---|---|---|
| trusted folder | agent | effective permission of `read_file` for reading, the higher of `write_file` and `edit` for writing; two findings if they differ | `Configured` | High |
| untrusted folder, current directory | agent | same | `Observed` | Medium |
| path rule | agent | `Read` or `Write`, `Allow` or `Deny` | `Configured` | High |
| `auto-approve` | agent | everything, `ReadWrite`, `Allow`, warning "dangerous mode" | `Configured` | High |
| shell | agent | everything, `ReadWrite`, `Ask` or `Allow`, warning that there is no sandbox | `Potential` | High |
| file tools outside the working folder | agent | everything, `Ask` or `Allow` (`smart-approve`) | `Potential` | High |
| local MCP server | MCP server | everything, `ReadWrite` | `Potential` | High |
| path argument of an MCP server | MCP server | directory `ReadWrite` for the filesystem server, otherwise access unknown | `Configured` | High / Medium |

The "everything" findings of a project appear only if its configuration changes them. Remote MCP servers are only counted.

Vibe counts as **configured** if its home folder or the managed configuration exists. The version is not determined.

## 8. Privacy while reading

- `env`, `headers`, `url`, `auth` and `api_key_env` of MCP servers are never read into findings.
- Command lines go through `redact::redact_args`.
- Of all files only the keys in section 4 are used; the rest is dropped after parsing.

## 9. Diagnostics

Ignored configuration of an untrusted folder, cached cloud settings, unknown policy, custom agent, `re:` patterns, rules in Vibe's undocumented form, a permission overridden by the policy, a replaced deny list, a deny rule for only one write tool, disabled and shadowed MCP servers, wrong types, invalid TOML.

## 10. Verified checks

The results of the fixtures `linux-basic`, `project-levels` and `auto-approve` were compared with the decisions of Vibe 3.2.9 for the same files (reading and writing, inside and outside the working folder). Precedence, patterns and policies were checked the same way with 36 further configurations. Windows paths and MCP servers were checked against the source only.

## 11. Known limitations

- **Session-only settings** are invisible: command-line options, `VIBE_*` environment variables except `VIBE_HOME`, folders added or trusted for one session, a policy changed in a running session.
- **Cloud settings** of an organisation and features switched on remotely are not visible; cached settings are only detected.
- **Custom agents**, plugins and hooks are not evaluated.
- **Files that always ask:** Vibe asks before it uses `.env` and `.envrc` files, also inside the working folder. This is not shown per folder.
- **Folders that may not be read** are shown in the tree as "no access", although a deny rule for `read_file` alone does not stop writing. The rule itself is listed under the sources.
- **Rules for shell commands** (`tools.bash.allowlist`, `.denylist`) are not shown.
- **Several levels of rules:** a user rule replaced by a project is still shown at that project; the diagnostic names it.
- **Not documented, so not evaluated** (compared with all Vibe pages on 2026-12-24): the experimental sandbox (`experimental_enable_sandbox`, `sandbox.*`), the app's project list `local_projects.toml`, `cwd` of MCP servers, and the form in which "always allow" is saved. If the sandbox is switched on, the report shows more shell access than there is. Projects of the app appear only if they are in `trusted_folders.toml`.
- **Shell tools on Windows:** `powershell` and `git_bash` are not documented names; [issue 36](https://github.com/rphki/ai-agent-access-inspector/issues/36) covers the documented `windows_shell`.
- **MCP servers** reach everything the user can reach.

## 12. Fixtures

In `fixtures/mistral-vibe/` (test `mistral_vibe_fixtures`):

| Fixture | Content |
|---|---|
| `linux-basic` | default policy, `config.d` order, path rules of every kind, trusted and untrusted folders, a project list that must not be read |
| `project-levels` | one policy per project, closest project configuration, trust of the file's folder, replaced deny list |
| `macos-managed` | managed configuration against `auto-approve`, custom agent, cached cloud settings |
| `windows-basic` | Windows paths, disabled shell tools |
| `auto-approve` | ignored deny rule, `never` and `outside_workdir` |
| `mcp` | filesystem server, command line with a token, remote and disabled server, project server, secrets in files that are never read |
| `vibe-home` | `VIBE_HOME`, `enabled_tools`, agent `plan`, current directory |
| `malformed` | invalid TOML, wrong types, unknown policy, `re:` pattern |
| `not-detected` | no Vibe files |
