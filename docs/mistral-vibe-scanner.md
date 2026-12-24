# Specification: Mistral Vibe scanner

This document defines which files the Mistral Vibe scanner reads, which keys it evaluates and how it translates them into findings. Changes: [AI-0004](../change-specs/AI-0004-mistral-vibe-scanner.md), [AI-0014](../change-specs/AI-0014-mistral-vibe-restrictions.md).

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

Source classification as for Claude Code ([specification](claude-code-scanner.md), section 1): **documented** or **heuristic** (at most `Confidence::Medium`).

## 2. How Vibe controls file access

1. **Working folder.** File tools work in the folder Vibe is started in. Outside of it they ask, or refuse with `outside_workdir = "deny"`.
2. **Approval policy.** `ask`, `accept-edits` (default), `smart-approve` or `auto-approve`.
3. **Tool permission.** `always`, `ask` or `never` per tool. Defaults: `read_file` `always`; `write_file`, `edit` and `bash` `ask`.
4. **Path rules.** `allowlist` and `denylist` per file tool.
5. **Shell.** Commands run with the user's rights and without a sandbox. Simple read-only commands in the working folder run without a prompt.
6. **Sandbox.** Experimental, undocumented and off by default. It restricts shell commands only.
7. **Trust.** It decides only whether a `.vibe/config.toml` is loaded. Vibe also works in untrusted folders.
8. **MCP servers** are plain child processes with the user's rights.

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
| Projects | `local_projects.toml` in Vibe's home | `Project` | heuristic |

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
| `enabled_agents`, `disabled_agents` | approval policies that are not available (section 5) |
| `enabled_tools`, `disabled_tools` | tools that are off; `*` and `?` are evaluated, `re:` patterns become a diagnostic |
| `tools.<tool>.permission` | permission of `read_file`, `write_file`, `edit` and the shell tools (`bash`; on Windows also `windows_shell`, and `powershell`, `git_bash`, section 5) |
| `tools.<file tool>.allowlist`, `.allowlist_extra`, `.denylist` | path rules |
| `tools.<file tool>.sensitive_patterns` | rules with effect `Ask`; the built-in `.env` patterns are left out |
| `experimental_enable_sandbox` | must be `true` for the sandbox; ignored in a project (heuristic) |
| `sandbox.enabled`, `.auto_allow`, `sandbox.filesystem.default`, `.rules` | access the sandbox gives without a prompt; what it blocks is not counted (heuristic, section 7) |
| `enable_mcp` | `false`: no MCP servers |
| `mcp_servers[]`: `name`, `transport`, `command`, `args`, `cwd`, `disabled` | MCP servers |

From `trusted_folders.toml` only `trusted` and `untrusted` are read, from `local_projects.toml` only `projects[].root_paths`.

## 5. Precedence and merging

Managed, then project, then `config.toml`, then `config.d/`. The highest value wins, with these exceptions:

- `disabled_tools` of all files are added up.
- `allowlist_extra` adds to the lists below it; `allowlist` replaces them.
- `denylist` is replaced, so a project's list removes the user's rules for that project (diagnostic).
- `mcp_servers` are joined by name; the higher entry replaces the lower one completely.
- **Agent lists.** A policy is unavailable if a non-empty `enabled_agents` leaves it out, or else `disabled_agents` matches it; the lists of the managed configuration apply on top. A list of agents without a policy allows only `ask`; one that names neither a policy nor the `default` agent changes nothing unless it is managed. Which policy replaces an unavailable one is not documented: the first available of `accept-edits`, `smart-approve`, `ask`, `auto-approve` is assumed, with a diagnostic. Also not documented: how lists of several files combine (enabled entries are added up, only the highest `disabled_agents` counts). Custom agents are not discovered, and a `re:` entry in `enabled_agents` admits every policy.
- **Windows shell.** The documentation names the tool `windows_shell`, Vibe 3.2.9 `powershell` and `git_bash`. The shell counts while any of these or `bash` is left, so that neither name makes it look safer; turning off only one side is a diagnostic.
- For folders, the decision for the closest folder in `trusted_folders.toml` counts.

## 6. Path rules

Vibe compares a rule with the full path of the file. Deny rules win over allow rules.

| Rule | As allow rule | As deny rule |
|---|---|---|
| `/data/*`, `/data/**` | files directly in the folder (`Glob`) | everything below (`Directory`) |
| `/data/file.txt` | this file | this file |
| `*.pem`, `**/x` | anywhere (`Glob` without a folder) | same |
| `vibe-path:directory_recursive:/data`, `vibe-path:exact:/data/x` and the same with `vibe-path-read:` (written by Vibe for "always allow") | everything below, or this file | never matches |
| `~/data/*`, `data/*`, `/data` (a folder) | never matches | never matches |

`sensitive_patterns` follow the same table as allow rules, with effect `Ask`; a list replaces the lower ones. Vibe asks even for a tool set to `always`, but `allowlist` wins and `auto-approve` asks for nothing ("not effective"). A pattern of only one of `write_file` and `edit` becomes a diagnostic if the other one changes files without asking.

A rule that never matches gets the warning "not effective" (`ruleNeverMatches`), as do deny rules under `auto-approve` (`overriddenByHigherScope`). A deny rule that covers only one of `write_file` and `edit` does not protect the files and becomes a diagnostic instead of a finding.

## 7. Working folders and findings

Working folders are the entries of `trusted_folders.toml`, the projects in `local_projects.toml` and the current directory of the scan. Each one is evaluated with the project configuration that applies there.

| Source | Subject | Access and effect | Status | Confidence |
|---|---|---|---|---|
| trusted folder | agent | effective permission of `read_file` for reading, the higher of `write_file` and `edit` for writing; two findings if they differ | `Configured` | High |
| untrusted folder, project of the app, current directory | agent | same | `Observed` | Medium |
| path rule | agent | `Read` or `Write`, `Allow` or `Deny` | `Configured` | High |
| sensitive pattern | agent | `Read` or `Write`, `Ask` | `Configured` | High |
| `auto-approve` | agent | everything, `ReadWrite`, `Allow`, warning "dangerous mode" | `Configured` | High |
| shell | agent | everything, `ReadWrite`, `Ask` or `Allow`, warning that there is no sandbox, or that the experimental one is not counted | `Potential` | High |
| file tools outside the working folder | agent | everything, `Ask` or `Allow` (`smart-approve`) | `Potential` | High |
| sandbox default | agent | everything, according to `sandbox.filesystem.default` | `Potential` | Medium |
| sandbox rule `read` or `read-write` | agent | path with `Read` or `ReadWrite` | `Configured` | Medium |
| local MCP server | MCP server | everything, `ReadWrite` | `Potential` | High |
| path argument of an MCP server | MCP server | directory `ReadWrite` for the filesystem server, otherwise access unknown | `Configured` | High / Medium |

The sandbox is undocumented, so it never makes the report look safer: the shell finding stays, and `blocked` rules and `allow_unsandboxed = false` have no effect on the result ([AI-0011](../change-specs/AI-0011-undocumented-sources.md)).

The "everything" findings of a project appear only if its configuration changes them. Remote MCP servers are only counted.

Vibe counts as **configured** if its home folder or the managed configuration exists. The version is not determined.

## 8. Privacy while reading

- `env`, `headers`, `url`, `auth` and `api_key_env` of MCP servers are never read into findings.
- Command lines go through `redact::redact_args`.
- Of all files only the keys in section 4 are used; the rest is dropped after parsing.

## 9. Diagnostics

Ignored configuration of an untrusted folder, cached cloud settings, unknown policy, excluded policy, Windows shell names, custom agent, `re:` patterns, a permission overridden by the policy, a replaced deny list, a deny rule or sensitive pattern for only one write tool, disabled and shadowed MCP servers, wrong types, invalid TOML.

## 10. Verified checks

The results of the fixtures `linux-basic`, `project-levels` and `auto-approve` were compared with the decisions of Vibe 3.2.9 for the same files (reading and writing, inside and outside the working folder). Precedence, patterns and policies were checked the same way with 36 further configurations. The sandbox, Windows paths and MCP servers were checked against the source only.

## 11. Known limitations

- **Session-only settings** are invisible: command-line options, `VIBE_*` environment variables except `VIBE_HOME`, folders added or trusted for one session, a policy changed in a running session.
- **Cloud settings** of an organisation and features switched on remotely are not visible; cached settings are only detected.
- **Custom agents**, plugins and hooks are not evaluated.
- **Files that always ask:** Vibe asks before it uses `.env` and `.envrc` files, also inside the working folder. This is not shown per folder. Own `sensitive_patterns` are shown as rules; that a list without the built-in entries removes this protection is not.
- **Folders that may not be read** are shown in the tree as "no access", although a deny rule for `read_file` alone does not stop writing. The rule itself is listed under the sources.
- **Rules for shell commands** (`tools.bash.allowlist`, `.denylist`) are not shown.
- **Several levels of rules:** a user rule replaced by a project is still shown at that project; the diagnostic names it.
- **Sandbox:** what the experimental sandbox blocks is not shown, only that it is switched on.
- **`local_projects.toml`** is undocumented and may change without notice.
- **MCP servers** reach everything the user can reach.

## 12. Fixtures

In `fixtures/mistral-vibe/` (test `mistral_vibe_fixtures`):

| Fixture | Content |
|---|---|
| `linux-basic` | default policy, `config.d` order, path rules of every kind, trusted, untrusted and app folders |
| `project-levels` | one policy per project, closest project configuration, trust of the file's folder, replaced deny list |
| `macos-managed` | managed configuration against `auto-approve`, custom agent, cached cloud settings |
| `windows-basic` | Windows paths, disabled shell tools |
| `auto-approve` | ignored deny rule, `never` and `outside_workdir` |
| `sandbox` | sandbox with rules, stricter project |
| `mcp` | filesystem server, command line with a token, remote and disabled server, project server, secrets in files that are never read |
| `vibe-home` | `VIBE_HOME`, `enabled_tools`, agent `plan`, current directory |
| `malformed` | invalid TOML, wrong types, unknown policy, `re:` pattern |
| `restrictions` | excluded `auto-approve`, sensitive patterns |
| `not-detected` | no Vibe files |
