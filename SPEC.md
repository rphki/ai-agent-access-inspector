# AI Agent Access Inspector – Specification

What the application does today. This file describes the current behaviour, not its history. For how it is built, see [ARCHITECTURE.md](ARCHITECTURE.md); for goals and open items, see [docs/roadmap.md](docs/roadmap.md).

## Purpose

A local tool that shows which folders local AI agents can access according to their configuration: what is granted, what is denied, what is only potentially reachable, and why. It consists of a desktop application (GUI) and a command line tool (CLI) for macOS, Windows and Linux.

Properties that always hold:

- **Read-only.** It never changes agent configuration and never runs an agent, an MCP server or a helper program.
- **Local.** No network access, no telemetry, no account, no updater.
- **Explained.** Every finding names its source and says what it means.
- **Configured, not observed at runtime.** It evaluates configuration. It does not monitor what an agent actually does.
- **No secrets.** Tokens, keys and MCP environments are never shown, see [Privacy](#privacy-and-redaction).

## Supported agents

The application covers standalone agents that run locally and keep their permissions in readable configuration files. What is not covered is listed under [Out of scope](#out-of-scope).

| Scanner | Covers | Details |
|---|---|---|
| `claude-code` | Claude Code (CLI, IDE extensions, desktop app): settings of all levels, permission rules, additional directories, permission modes, sandbox, MCP servers, known projects | [docs/claude-code-scanner.md](docs/claude-code-scanner.md) |
| `codex` | ChatGPT desktop app and Codex CLI, which share `~/.codex`: configuration levels, `requirements.toml`, sandbox mode, permission profiles, projects, MCP servers, hints for plugins | [docs/codex-scanner.md](docs/codex-scanner.md) |
| `mistral-vibe` | Mistral Vibe: configuration levels, approval policy, path rules, trusted folders and projects, experimental sandbox, MCP servers | [docs/mistral-vibe-scanner.md](docs/mistral-vibe-scanner.md) |
| `demo` | fixed example findings for testing, only on request in the CLI | – |

An agent counts as detected if its configuration exists; the program itself is not searched for. Only the currently documented configuration format is supported. Undocumented sources are marked as heuristic and get at most medium confidence. They may add access to the report but never make it look smaller.

## Terms

The application deliberately avoids the blanket term "accessible". Every finding has these properties; the complete data model is in [docs/findings-model.md](docs/findings-model.md).

**Effect** – what the rule does:

- **Allow:** permits access without a prompt.
- **Ask:** permits access after a prompt.
- **Deny:** forbids access. Deny rules grant nothing, but are listed because they restrict other findings.

**Status** – how the access is known:

- **Configured:** explicitly written in a configuration.
- **Observed:** found in stored project or session information. Folders in which an agent merely worked are described as "used here": a trace, not a permanent permission.
- **Potential:** could be reachable because of the process context or operating system rights, see [Potential access](#potential-access).
- **Blocked:** configured but currently not reachable.
- **Unknown:** not enough information for a reliable assessment.

**Scope** – where it is configured: managed (administrator, highest priority), user, project, project (local), session, runtime, operating system.

**Confidence** – low, medium or high.

### Potential access

Without a sandbox, an agent can reach everything the user can reach through shell commands. Instead of listing every folder, the scanner produces one summarising finding, "effectively user rights". A configured sandbox replaces it with findings for the areas it opens.

## Scan

- Every scanner runs on its own. Invalid, unreadable or partially written files, unknown keys and uninterpretable rules never abort a scan; they become diagnostics. A crashing scanner is reported and the others continue.
- Only regular files up to 16 MiB are read. Of session logs only the beginning is read.
- Paths are resolved (`~`, supported environment variables, relative paths), normalised and checked on disk: existence, kind, symlink target. Contents of the granted folders are never read.
- Findings that say the same about the same location are merged and keep all their sources. Containment and allow or ask rules fully covered by a deny rule are recorded as relations.

**Warnings** (info, low, medium, high) point out:

- the filesystem root, a whole drive, the home directory or a folder above it,
- credential locations such as `~/.ssh` and personal folders such as `~/Documents`,
- granted paths that do not exist and symlinks that point elsewhere,
- conflicting rules, probable mistakes and configuration that is not effective,
- dangerous permission modes and shell access without a sandbox.

## GUI

The GUI always scans the real system with all scanners for real agents. It scans on start; *Scan again* repeats the scan. The last scan report is kept in memory only; what is remembered between starts is described under [History](#history).

### Access tree

The left side shows one tree for all agents, with only the folders an agent or MCP server has access to.

- Folders with access have a folder icon and can be selected. Folders that only group others are grey, without an icon.
- Levels that neither grant access nor branch are merged into one label (`Developer/shop`). The home directory and the levels above it are left out; places outside of it are shown with their full path.
- A folder with the same access as a folder above it gets no entry of its own; the details of the upper folder list it.
- *Whole computer* at the top stands for access that is not limited to a folder: shell commands, MCP servers, plugins, reading in Codex's sandbox, Mistral Vibe's file tools outside its working folder.
- A warning sign marks entries with warnings of medium or high severity, and closed branches that contain one.
- Small trees (up to 20 entries) start fully open, larger ones only where there is a warning. The first folder is selected.

### History

The GUI remembers who had access to what and shows what has changed. After every scan, also the one at the start, it saves a new state if the access differs from the last saved one; otherwise nothing is saved.

- A bar above the tree shows the time of the state and how many places have more or less access than before. Its arrows step through the states, its date opens the list of all.
- A dot with a plus marks a place or an agent with more access than in the state before, a dot with a minus one with less. What is gone stays visible very faintly. A closed branch shows the dots of what is inside. The details name the access before.
- If only one of several agents lost its access, the folder itself stays normal.
- After the next start without a change the dots are gone. They appear again when a state is chosen in the history.
- An earlier state shows only the access: no sources, warnings or review question.
- For the first difference after an update of the app, the dots are grey and a notice says that new rules of the app are the probable reason.
- If a configuration file cannot be evaluated any more, the agent keeps its last valid access, nothing is saved for it, and a notice names the file. Changes of other agents are saved as usual.
- If a folder was deleted, its access counts as gone, with that reason.
- Compared is the resulting access, not the configuration: a rule that is moved or repeats another one is no change. Folders that Codex protects by itself, such as `.git`, are not compared.
- The last 100 states are kept, in one file on this computer. *Delete history …* in the menu removes them. A history file that cannot be read is reported and never overwritten.

What the file contains: [docs/privacy.md](docs/privacy.md#7-history). The CLI has no history, and an export never contains it.

### Checked agents

Below the tree, the GUI lists every supported agent as *found* or *not found*. The area can be collapsed to one line, *AIAA Inspector Info*; the choice is remembered. *What is checked?* opens a dialog that says what is covered for each agent and what is [out of scope](#out-of-scope).

If there is no entry to select, this list takes the place of tree and details. If no agent was found, it names the usual configuration folder of each.

### Limits and explanations

Below the list, two dialogs explain that the result is an overview, not a guarantee, and a link opens the [About window](#about-window):

- *What is checked?* starts with the disclaimer: the app shows what the configuration allows as far as it is known from the official documentation, which is checked regularly for changes, promises neither completeness nor being up to date, and does not make anything secure.
- *How reliable are the permissions?* explains the difference between rules, sandbox and container, then for each agent its rules, sandbox, advantage, drawback, files and documentation, and finally how to run an agent in Docker Sandboxes and what stays open there.

The texts are fixed and do not depend on the scan. Links open official documentation in the default browser.

### Details

The right side shows the selected entry:

- Each agent and MCP server with *Read*, *Write*, *Read + write* or *Unclear*, including access through a folder above. A line below names conditions and exceptions: prompts, read-only or blocked places, patterns.
- Warnings, except informational ones.
- Below warnings about wide access, *Do you need this?* opens a prompt to copy and links to the documentation of the agents concerned, see [Review question](#review-question).
- Clicking an agent opens its reasons in place, one agent at a time: a short reason, who set it (the user, a project, the administrator or the agent itself) and the file. Subfolders without an entry of their own are named there. The tooltips show the full explanation, and the full path, position and value.
- Clicking the file opens a `.json` or `.md` source in its default application; other files, including `.toml`, are only shown in the file manager. Access that follows from the settings as a whole has no file.
- Under *Whole computer*, several MCP servers share one row, and so do several plugins. The opened row names each with the agent it belongs to.
- Clicking the path shows the folder in the file manager.

Access is what the configuration says: deny rules beat ask rules, ask rules beat allow rules. A prompt before writing is derived from Claude Code's permission mode; without a configured mode this is `auto`, which does not ask. What a sandbox hides from shell commands is named in the entry for the whole computer.

### Review question

The question *Do you need this?* appears once per entry, closed, and only below warnings of medium or high severity about wide access: the home directory, the file system or a drive, personal folders, credential locations, modes without prompts, a shell without a sandbox. Opened, it offers a prompt with which the user can ask the agent how to limit the access according to its own documentation, without changing anything yet. The path is the only part of the prompt that comes from the scan. The app recommends no settings, gives no rating and changes nothing.

### Menu

- *Scan again* repeats the scan. The menu next to it contains the export, the language, the time of the last scan and:
  - *Agents:* detection state, where it was detected, version and a summary, e.g. permission mode and sandbox.
  - *Not in the tree:* findings without an entry, by reason: missing folder, not effective, only restricting or overridden, no fixed folder, temporary folder. Each line shows the place or rule, the reason, who set it and the file.
  - *Diagnostics* of the scan.
  - *Delete history …*, after a confirmation.
- Banners appear for: agent without relevant configuration, partially successful scan, unreadable files, invalid configuration. An internal error is shown with the option to scan again.

### Language and accessibility

- German and English. The first choice follows the system language, any other language gives English. The language can be switched and is remembered.
- Paths, rule patterns and other technical values are never translated.
- Usable by keyboard, with labels for screen readers.

### About window

- Opened from the application menu on macOS, from the *Help* menu on Windows and Linux, and from the link below the checked agents. The menu entry follows the language of the GUI.
- A dialog in the main window without a close button: Esc or a click beside it closes it.
- Shows name, icon, version, copyright and licenses of code, icon and photo, a link to the repository, the author's photo and two websites. The links open in the browser. The websites are mentioned nowhere else in the application.
- *open source software* lists all libraries with version, license, copyright and full license text, without a network connection.

## CLI

The CLI is English only.

```text
ai-agent-access-inspector scan [--agent ID]... [--format json|markdown] [--paths full|home|anonymized] [--verbose] [--home DIR] [--cwd DIR] [--fixture DIR]
ai-agent-access-inspector list-scanners
```

| Option | Default | Effect |
|---|---|---|
| `--agent` | all real agents | scanner to run, repeatable |
| `--format` | `json` | output format |
| `--paths` | `full` | path privacy, see [Export](#export) |
| `--verbose` | off | Markdown: also informational diagnostics. JSON always contains all |
| `--home` | real home directory | other home directory, not with `--fixture` |
| `--cwd` | none | directory to treat as the current project |
| `--fixture` | none | scan a simulated system from a directory with `fixture.json` |

Exit codes: `0` success (also with diagnostics), `1` error (e.g. unknown scanner, invalid fixture), `2` invalid arguments.

## Export

- Formats: Markdown (readable; GUI in its language, CLI in English) and JSON (message keys, parameters and English texts).
- Path privacy: full paths (default), home directory as `~`, or additionally anonymised user names. Except for full paths, finding ids are renumbered.
- The GUI asks for the file in a save dialog and suggests `ai-agent-access-report-<date>` with the date of the scan. The CLI prints to standard output.
- Exports happen only on an explicit action.

## Privacy and redaction

- Only the configuration files listed in the scanner specifications are read, and only the needed keys are kept.
- Values that look like secrets are replaced by `<redacted>` in everything that is shown or exported. This is a heuristic.
- MCP `env`, headers, tokens, OAuth settings and remote URLs are never shown.

Details and limits: [docs/privacy.md](docs/privacy.md).

## Distribution

Each release contains GUI installers and CLI archives for macOS (Apple Silicon and Intel), Windows x64 and Linux x64, with checksums. Files and process: [docs/release-process.md](docs/release-process.md). The macOS app is signed and notarized, the other files are not signed. In `0.x` versions, the JSON format and the scanner interface may still change incompatibly.

## Known limitations

- The result is an overview, not a guarantee: the agents change often, and the scanners follow the documentation known when the version was built.
- Settings that exist only on a command line, for a single session or on a server are not visible.
- MDM profiles on macOS are only detected; registry policies on Windows are not detected for Claude Code.
- Plugins and their MCP servers are not evaluated. Codex plugins are only hinted at.
- MCP servers can reach everything the user can reach, regardless of their arguments.
- Only the local agent is covered, not the connectors or uploads of ChatGPT.
- Heuristic sources, such as project lists and app state, may change without notice.
- The history shows differences between scans, not when a change was made or by whom. What the scanners do not evaluate does not appear as a change.
- Redaction and anonymisation can miss something. Read an export before sharing it.
- The GUI has been tested mainly on macOS.

Per agent: [Claude Code](docs/claude-code-scanner.md#11-known-limitations), [ChatGPT / Codex](docs/codex-scanner.md#11-known-limitations), [Mistral Vibe](docs/mistral-vibe-scanner.md#11-known-limitations).

## Out of scope

- editors and their built-in agents, such as Cursor, VS Code or WebStorm; Claude Code and Codex running as an editor extension are covered
- chats and their cloud services, such as connectors and uploads in ChatGPT or Le Chat
- changing or revoking permissions
- monitoring running agents, the filesystem or the network
- proof that a sandbox is actually effective
- cloud dashboard, user account, telemetry, auto-update
- plugins with dynamically loaded third-party code
