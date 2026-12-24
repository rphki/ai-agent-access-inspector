# Privacy

The AI Agent Access Inspector works locally and only reads. This page describes which data it touches, what it shows and what leaves the computer: nothing, unless you export a report yourself.

## 1. Binding properties

- No network access, no telemetry, no automatic error reports, no updater.
- No change to any agent configuration; files are only opened for reading.
- No program is executed: neither the agent nor configured MCP servers or helper programs.
- Links to documentation and those in the About window open in your browser, only when you click them. The address is fixed and contains nothing about you or your configuration.
- Exports are only written on an explicit action, to the file you choose.
- The GUI remembers earlier access states in one file on your computer (section 7). You can delete it in the menu.

## 2. What is read

Only the configuration files of the supported agents, at the locations listed in the specifications of the [Claude Code scanner](claude-code-scanner.md), the [ChatGPT/Codex scanner](codex-scanner.md) and the [Mistral Vibe scanner](mistral-vibe-scanner.md). The scanners read only the keys they evaluate and drop everything else right after parsing; for example, account data in `~/.claude.json` is never kept. Session logs are read only up to their first lines, to find the project directory. Files are only read if they are regular files below a size limit.

From `sandbox.credentials` in Claude Code's settings, only `preset` and the `path` and `mode` of the listed files are used. The credential files themselves are never opened.

For ChatGPT/Codex, the scanner reads `config.toml` files, `requirements.toml` (the identity of allowed MCP servers is only compared, not shown), and from the app's state file `~/.codex/.codex-global-state.json` only the project folders, the folders of chats without a project and the permission mode selected in the app. It never reads `auth.json`, sessions, logs, histories or the app's databases.

For Mistral Vibe, the scanner reads `config.toml` files, `config.d/*.toml`, `managed_config.toml`, `trusted_folders.toml`, and from `local_projects.toml` only the project folders. It never reads `.env`, token files, logs or the history.

Whether a path exists, and whether it is a file, directory or symlink, is checked on disk. File contents in these locations are not read.

## 3. What is never shown

- Environment variables, headers and OAuth settings of MCP servers (Claude Code: `env`, `headers`, `headersHelper`, `oauth`; Codex: `env`, `env_vars`, `http_headers`, `env_http_headers`, `bearer_token_env_var`, `auth`, `oauth`; Mistral Vibe: `env`, `headers`, `api_key_env`, `auth`), and the URLs of remote servers.
- Values that look like secrets, wherever they appear in the output. They are replaced by `<redacted>` (section 4).
- Complete configuration files.

## 4. Redaction

Before a scan result is shown or exported, all free text in it passes through the redaction in `inspector-core` (`redact.rs`): rule patterns, values from configuration files, MCP command lines and message parameters. The following are replaced:

- values of secret flags such as `--token`, `--api-key`, `--password` (`--token abc` and `--token=abc`),
- values of secret-looking assignments such as `GITHUB_TOKEN=…`, `DB_PASSWORD=…`,
- authentication headers and schemes: `Authorization: Bearer …`, `X-Api-Key: …`,
- known token formats (`ghp_`, `github_pat_`, `glpat-`, `sk-`, `xoxb-`, `AKIA`, `AIza`, …),
- URLs with secret query parameters (`?token=`, `?key=`, …),
- long random-looking strings without a path separator.

Redaction is a **heuristic**. A secret without a recognisable format that is given as a plain argument (e.g. `server mypassword`) is not recognised. Paths are never redacted. If you share a report, read it first.

Finding ids are computed from the redacted values, so they do not carry a trace of a secret either.

## 5. Exports and path privacy

Reports can be exported as JSON (machine-readable, English texts with message keys) or Markdown (readable; from the GUI in its language, from the CLI in English). Before exporting you choose how paths are shown:

| Option | GUI | CLI | Effect |
|---|---|---|---|
| Full paths | "Full paths" | `--paths full` (default) | paths as they are |
| Home as `~` | "Home directory as ~" | `--paths home` | the own home directory becomes `~`, e.g. `/Users/alice/app` → `~/app` |
| Anonymised | "… and anonymised user names" | `--paths anonymized` | additionally, names in user directories (`/Users/<name>`, `/home/<name>`, `C:\Users\<name>`, also in Claude Code's encoded project directories such as `-home-alice-app`) become `user`; other users become `user2`, `user3`, … |

With `home` and `anonymized`, finding ids are renumbered (`finding-1`, …), because regular ids are derived from paths and could be used to confirm a guessed path.

Limits: anonymisation replaces the home directory and names in user directories. Other personal names in paths (e.g. `/Volumes/Alice's Disk`, project folders named after people) and host names are kept. In the anonymised mode, a word in a dash-separated name that follows `-home-` or `-Users-` (e.g. `my-home-made-tool`) is replaced too; that hides more than necessary but never less.

## 6. Where data stays

- The GUI keeps the last scan report in memory only; it is gone when the application is closed. The chosen language is remembered in the web view's local storage.
- Nothing is written anywhere except the history of the GUI and export files you save yourself. The CLI writes nothing.

## 7. History

The GUI saves a state when the access differs from the last saved one, without asking each time. Everything is in the file `history.json` in the application's local data folder:

| System | Folder |
|---|---|
| macOS | `~/Library/Application Support/io.github.rphki.ai-agent-access-inspector` |
| Linux | `~/.local/share/io.github.rphki.ai-agent-access-inspector` |
| Windows | `%LOCALAPPDATA%\io.github.rphki.ai-agent-access-inspector` |

- **Contained:** for each of the last 100 states its time, the operating system and app version, the folders and files with access, which agent, MCP server or plugin may read or write there, exceptions and patterns of the rules, and the paths of configuration files that could not be evaluated.
- **Not contained:** contents of configuration files, commands of MCP servers, tokens or other credentials. Texts taken from rules have passed the redaction of section 4.
- **Paths are in clear text**, including your user name and the names of projects that you have deleted since. Whoever can read your files can read them there. On macOS and Linux only your user account may read the file.
- *Delete history …* in the menu deletes the file. The next scan starts a new one. Uninstalling the application may leave the file behind.
- The history is never part of an export and never leaves the computer through the application. Your own backups may contain it.

See [SECURITY.md](../SECURITY.md) for reporting vulnerabilities and [security-checks.md](security-checks.md) for how these properties are checked in each phase.
