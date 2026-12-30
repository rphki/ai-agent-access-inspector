# AI Agent Access Inspector

A local desktop application and command line tool that shows which folders local AI agents can access according to their configuration: what is granted, what is denied, what is only potentially reachable, and why.

It currently supports three agents: **Claude Code**, **ChatGPT / Codex** and **Mistral Vibe**, see [Scope](#scope).

- **Read-only:** it never changes agent configuration and never runs the agent or its MCP servers.
- **Local:** no network access, no telemetry, no account. Nothing leaves your computer unless you export a report yourself.
- **With a history:** the application remembers earlier states on your computer and marks what was added or removed since the last one.
- **Explained:** every finding names its source file and position, says what it means and warns about broad or sensitive grants.

![Access tree with the details of a folder](docs/images/overview.png)

> **Status:** pre-release (`0.x`). The macOS app is signed and notarized, the Windows installer is not signed yet, see [Installation](#installation). The GUI is available in English and German ([German detail view](docs/images/detail-de.png)).

## An overview, not a guarantee

The tool shows what your agents may do according to their configuration, as far as it is known from the official documentation. The documentation is checked regularly for changes, which reach the tool with a new version. The tool does not promise to be complete or up to date: with AI agents, something can change every few days. It is meant to give you a feeling for what is open, not to make anything secure.

Rules in an agent's settings prevent many accidents, but a coding agent writes and runs programs, and rules alone do not stop those. If you want to rely on a boundary, run the agent in an isolated environment, for example with [Docker Sandboxes](https://docs.docker.com/ai/sandboxes/). *How reliable are the permissions?* in the application explains this for each agent.

## Scope

The tool covers standalone agents that run on your computer and keep their permissions in readable configuration files.

| Supported agent | Covers |
|---|---|
| **Claude Code** | command line, desktop app and editor extensions |
| **ChatGPT / Codex** | the local agent of the ChatGPT desktop app, the Codex CLI and its editor extension |
| **Mistral Vibe** | Mistral's local coding agent |

The MCP servers configured for these agents are included.

**Not covered:**

- **Editors and their built-in agents**, such as Cursor, VS Code or WebStorm. Claude Code and Codex are covered when they run as an extension in an editor.
- **Chats and their cloud services**, such as connectors and uploaded files in ChatGPT or Le Chat.
- **What an agent actually does.** The tool reads the configuration; it does not monitor agents and does not change their permissions.

## What it shows

The application shows one tree of all folders your agents have access to, and nothing else: no empty levels, no irrelevant folders. *Whole computer* at the top stands for access that is not limited to a folder, for example through shell commands without a sandbox or MCP servers.

Selecting a folder shows which agents and MCP servers can **read** or **write** there, whether they ask first, and what is excepted. Warnings point out broad or sensitive grants, such as the whole home directory or credential folders. Clicking an agent shows in a few words why it has access, who set it and in which file. The tooltip of the file shows the position and the original rule.

![Details of a folder with the configuration sources](docs/images/results-detail.png)

Below the tree, the application lists the supported agents and whether each was found. *What is checked?* explains what is covered and what is not.

Rules without an effect, folders that no longer exist and diagnostics are in the menu.

The full data model is described in [docs/findings-model.md](docs/findings-model.md); how the agents' configuration is evaluated in [docs/claude-code-scanner.md](docs/claude-code-scanner.md), [docs/codex-scanner.md](docs/codex-scanner.md) and [docs/mistral-vibe-scanner.md](docs/mistral-vibe-scanner.md).

## Weekly documentation check

Once a week, a coding agent compares the vendors' documentation with the state the scanners were built for, and writes down what would have to change. The process and every result are in [change-scans/](change-scans/README.md).

## Installation

Download the file for your system from the [releases page](https://github.com/rphki/ai-agent-access-inspector/releases):

| System | File |
|---|---|
| macOS 11 or later (Apple Silicon and Intel) | `ai-agent-access-inspector-gui-<version>-macos-universal.dmg` |
| Windows 10/11 x64 | `ai-agent-access-inspector-gui-<version>-windows-x64-setup.exe` |
| Debian, Ubuntu and derivatives, x64 | `ai-agent-access-inspector-gui-<version>-linux-amd64.deb` |
| command line only | `ai-agent-access-inspector-<version>-<platform>.tar.gz` / `.zip` |

Each release also contains the installers under fixed names, so these links always download the latest version: [Mac](https://github.com/rphki/ai-agent-access-inspector/releases/latest/download/ai-agent-access-inspector-mac.dmg), [Windows](https://github.com/rphki/ai-agent-access-inspector/releases/latest/download/ai-agent-access-inspector-windows-setup.exe), [Linux](https://github.com/rphki/ai-agent-access-inspector/releases/latest/download/ai-agent-access-inspector-linux.deb).

**Check the download** against `SHA256SUMS` from the same release:

```bash
shasum -a 256 -c SHA256SUMS --ignore-missing    # macOS
sha256sum -c SHA256SUMS --ignore-missing        # Linux
```

On Windows: `Get-FileHash <file> -Algorithm SHA256` in PowerShell and compare with `SHA256SUMS`.

**The first start:**

- **macOS:** open the `.dmg` and drag the app to *Applications*. It is signed and notarized by Apple; on the first start macOS only asks whether you want to open an app from the internet. The command line tool is not signed: remove the quarantine flag with `xattr -d com.apple.quarantine ai-agent-access-inspector`.
- **Windows:** the installer is not signed yet, so SmartScreen shows "Windows protected your PC". Click *More info → Run anyway*.
- **Linux:** install the package with `sudo apt install ./ai-agent-access-inspector-gui-*-linux-amd64.deb`. The GUI needs WebKitGTK 4.1 (included in current Ubuntu and Debian releases). On other distributions, use the command line tool or build the GUI yourself.

## Usage

Start the application. It scans immediately; *Scan again* repeats the scan after you changed a configuration.

**History:** whenever a scan finds other access than the last one, the application saves the new state. An orange dot with a plus marks what was added, one with a minus what is gone. The arrows above the tree show earlier states. They are stored in one file on your computer that contains folder names in clear text, also of projects you have deleted, but no configuration contents or credentials. *Delete history …* in the menu removes it ([details](docs/privacy.md#7-history)).

**Do you need this?** Below warnings about wide access you find a prompt to copy, with which you can ask the agent how to limit it. The application itself changes nothing.

**Export:** *Export …* in the menu saves the report as Markdown (readable, in the GUI language) or JSON (machine-readable). Before saving you choose how paths appear: full, with the home directory as `~`, or additionally with anonymised user names. Secrets such as tokens are always redacted. What is read and what is never shown is described in [docs/privacy.md](docs/privacy.md).

![Export dialog](docs/images/export.png)

**Command line:** the same scan without a GUI, e.g. for scripts:

```bash
ai-agent-access-inspector scan                                   # JSON report of this system
ai-agent-access-inspector scan --format markdown                 # readable report (English)
ai-agent-access-inspector scan --format markdown --paths anonymized
ai-agent-access-inspector list-scanners
```

## Known limitations

- Only the configuration is evaluated, not what an agent actually did or does at runtime. Without a sandbox, shell commands can reach everything your user can; the tool reports this as one *Potential* finding instead of listing every folder.
- Settings given only on the command line or by a server-managed policy, plugins and their MCP servers are not evaluated; MDM profiles are only detected. Details: [Claude Code scanner, known limitations](docs/claude-code-scanner.md#11-known-limitations).
- ChatGPT / Codex: command-line flags (`--sandbox`, `--add-dir`, `--profile`), cloud-managed requirements and a mode changed for a single chat are not visible; plugins such as computer use are only hinted at; the app's state file is undocumented and read heuristically. Only the local agent is covered, not ChatGPT's connectors or uploads. Details: [ChatGPT/Codex scanner, known limitations](docs/codex-scanner.md#11-known-limitations).
- Mistral Vibe: command-line options, environment variables, cloud settings of an organisation and custom agents are not evaluated. Details: [Mistral Vibe scanner, known limitations](docs/mistral-vibe-scanner.md#11-known-limitations).
- Redaction of secrets is a heuristic, and anonymisation covers the home directory and user directories only; read an export before you share it ([privacy](docs/privacy.md)).
- The Windows installer and the command line tool are not signed (see above). The GUI has been tested mainly on macOS.

## Development

Requirements: [Rust](https://rustup.rs/) (the version is pinned in `rust-toolchain.toml`), Node.js 24 and pnpm; on Linux the WebKitGTK development packages.

```bash
pnpm install
pnpm tauri dev                                  # GUI with hot reload
pnpm dev:demo                                   # GUI in the browser with example data
cargo run -p inspector-cli -- scan --agent demo # CLI with example data
cargo test --workspace && pnpm test             # tests
```

| Path | Content |
|---|---|
| `crates/inspector-core` | data model, path analysis, scanners, export (without Tauri) |
| `crates/inspector-cli` | command line program `ai-agent-access-inspector` |
| `src-tauri/`, `src/` | desktop GUI (Tauri, React) |
| `fixtures/` | simulated systems with invented data for tests |
| `docs/` | documentation |

- [docs/onboarding.md](docs/onboarding.md): build setup, tests and CI
- [CONTRIBUTING.md](CONTRIBUTING.md): how to contribute
- [docs/adding-a-scanner.md](docs/adding-a-scanner.md): support for another agent
- [SPEC.md](SPEC.md): what the application does
- [ARCHITECTURE.md](ARCHITECTURE.md), [docs/roadmap.md](docs/roadmap.md), [CHANGELOG.md](CHANGELOG.md)

## Security

Please report vulnerabilities privately, see [SECURITY.md](SECURITY.md). The threat model is in [docs/threat-model.md](docs/threat-model.md).

## Author

Raphael Kirchner

- Built with AI agents. I show how in my workshops: [rphki.com](https://rphki.com)
- Consulting for software and AI projects: [customwebcode.com](https://customwebcode.com)

## License

The source code is licensed under [Apache-2.0](LICENSE).

The application icon in [`src-tauri/icons/`](src-tauri/icons/) is excluded: Copyright 2026 Raphael Kirchner, all rights reserved (see [its license](src-tauri/icons/LICENSE) and [NOTICE](NOTICE)). Forks and redistributed builds must use their own icon, for example via `pnpm tauri icon path/to/your-icon.svg`.

The photo in [`src/photo/`](src/photo/) is excluded as well: Copyright 2026 Johanna Soll, all rights reserved (see [its license](src/photo/LICENSE)). Forks and redistributed builds must remove it.

The libraries in the released builds have their own licenses. The application lists them under *Help → About* (macOS: application menu) *→ open source software*, the command line archives in `THIRD-PARTY-LICENSES.txt`.
