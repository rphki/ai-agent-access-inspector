# Guide for coding agents

The only instruction file for all coding agents (Claude Code, Codex, Cursor and others) and people working in this repository. The short files in `.claude/rules/` only remind Claude Code of steps for certain files.

AI Agent Access Inspector: a local, cross-platform tool that shows which folders local AI agents can access according to their configuration. Read-only, no network, no telemetry.

[ARCHITECTURE.md](ARCHITECTURE.md) is imported at the end, so Claude Code always has the code map in context; other agents read it first. Read the other files when the table says so, instead of scanning the code:

| File | What it contains | Read it when |
|---|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | code map, scan flow, scan context, path analysis, commands, export | always |
| [SPEC.md](SPEC.md) | what the application does today: terms, GUI, CLI, export, limitations | you change or add behaviour, or need to know how something should work |
| [change-specs/](change-specs/README.md) | one spec per change or fix, naming rules, template | you start or implement a change |
| [docs/roadmap.md](docs/roadmap.md) | goals, decisions, versions, open items, status | you plan, or finish a feature |
| [docs/claude-code-scanner.md](docs/claude-code-scanner.md), [docs/codex-scanner.md](docs/codex-scanner.md), [docs/mistral-vibe-scanner.md](docs/mistral-vibe-scanner.md) | files and keys each scanner reads and how they become findings | you work on that scanner |
| [docs/adding-a-scanner.md](docs/adding-a-scanner.md) | step-by-step guide | you add a scanner |
| [docs/docs-watch/](docs/docs-watch/README.md) | which state of the vendors' documentation the scanners were compared with | you work on an issue from the docs check, or change what a scanner evaluates |
| [docs/findings-model.md](docs/findings-model.md) | data model and JSON format | you touch the model, the export or `src/types/report.ts` |
| [docs/privacy.md](docs/privacy.md), [docs/threat-model.md](docs/threat-model.md), [docs/security-checks.md](docs/security-checks.md) | what is read, redaction, threats, record of the security checks | you change what is read, shown, opened or exported |
| [third-party/README.md](third-party/README.md) | license list of the releases, approved licenses | you add or update a dependency, or bundle anything new |
| [docs/onboarding.md](docs/onboarding.md) | build setup, tests, CI | you need setup, or change the build or CI |
| [docs/release-process.md](docs/release-process.md) | how a release is made | a release is requested |

## Task lifecycle

- **Discussion, inspection and review are read-only.** For a plan or proposal, change nothing and wait. Respect pauses and "only locally".
- **Start a change** from the freshly fetched `main` on a new branch, never on `main` itself. Write the change spec first if one is needed (see [change-specs/README.md](change-specs/README.md)).
- **Do only what was requested:** no extra features, frameworks, abstractions or infrastructure. Ask before taking on more.
- **Finish** with the local checks, the updated documents (see below), a commit, a push and a pull request against `main`. Report what ran, what did not and what is unverified.
- **Never merge, tag or publish** without being asked. Check that a pull request is still open before pushing to its branch; if it was merged, continue on a new branch.
- Preserve edits you did not make. Never stash, discard, force-push or include them silently.
- **Progress lives in files:** note open points in the change spec or in `docs/roadmap.md`, so that work can continue in a fresh session.

After a change, keep the documents current:

| Changed | Update |
|---|---|
| behaviour | `SPEC.md`: the current state only, as briefly as possible, no history |
| structure (module, command, data flow) | `ARCHITECTURE.md` |
| what a scanner reads or evaluates | its specification, `docs/privacy.md` and its file in `docs/docs-watch/` |
| build, tests, CI | `docs/onboarding.md` |
| anything users notice | `CHANGELOG.md`, section `Unreleased` |
| feature or version done | status in `docs/roadmap.md` |

## Language

**English in the repository:** everything that lands in the repository is written in English: README, ARCHITECTURE, SPEC, `STATUS.md`, change specs, instructions for agents, comments, commit messages and pull requests. This holds even if the conversation with the maintainer is in German. Only texts for users of the product are in the languages of the product.

## Project status in `STATUS.md`

A repository can have a `STATUS.md` in its root. The maintainer's project dashboard shows its front matter. The file is optional: if it is missing, nothing is missing, so do not create an empty one.

- **Fields, all optional:** `status` (`active`, `stable`, `paused`, `inactive`), `note`, `next_step`, `waiting_for` (`raphael`, `agent`), `priority` (`high`, `medium`; leave it out for normal), `updated` (last checked, `YYYY-MM-DD`). Projects marked `inactive` are no longer developed and appear dimmed at the end of the list. All of the maintainer's repositories share these names.
- **Only what the repository does not already show:** decisions, reasons, the next step. No versions, open specs or releases.
- **Never secret:** the status is not hidden context. What not everyone may read belongs neither here nor in another note.
- **`HANDOVER.md`**, also optional, holds the detailed handover when one line is not enough. The dashboard links it, but only `next_step` becomes a task. If you change one of the two files, check the other.
- **Upkeep:** if you change the project and find a `STATUS.md`, check that it is still true. Do not invent anything.
- **`workbench.yaml`** tells the same dashboard how to list this repository: name, IDE, start command, port and the file that holds the version. If you change one of these, update it. Nothing secret belongs in it.

<!-- Shared standard for the maintainer's Tauri and Rust projects. Keep this section identical in all of them. -->
## Checks and security

- **Local checks are the default.** Before a commit, run the checks that match the change (see *Local checks by change*) and report what ran and what did not.
- **Pull requests, pushes and merges start no CI checks and no CodeQL scan.** This includes dependency changes made by hand: run the audits locally.
- **Dependabot pull requests** are the exception, because nobody has tested them locally: audits, format, Clippy, tests and frontend run automatically, on Ubuntu only.
- **Weekly:** `cargo deny`, the npm audit and the CodeQL security scan run on `main`; Dependabot proposes updates. Fix failed audits and CodeQL findings soon, they do not go away by themselves.
- **Windows, macOS and Linux on request.** Suggest a manual run when a change contains platform-specific code, but start it only when the maintainer agrees.
- **Releases** always require the full checks on all three systems. Never skip, weaken or work around them. Before tagging, run CodeQL on `main` and check that there are no open findings. Never start a release as a test without being asked.
- **GitHub settings:** `main` accepts changes only through pull requests, and Dependabot alerts and security updates are on. Actions are pinned to commit SHAs.

## Local checks by change

`pnpm check:changes` selects and runs the checks for the current branch; `pnpm check:all` runs everything. Git hooks run the fast ones before a commit and all matching ones before a push, and Claude Code runs them at the end of a turn. Never skip the hooks with `--no-verify` without being asked. Unchanged checks are not repeated. Report checks the script lists as `unavailable`.

The selection, defined in `scripts/local-checks.mjs` (keep both in step):

| Change | Checks |
|---|---|
| Only Markdown or `docs/` | none |
| `src/` | `pnpm typecheck && pnpm lint && pnpm test`, `pnpm build` |
| `src/locales/` | the `src/` checks and `cargo test -p inspector-core gui_catalog` |
| `crates/`, `src-tauri/` | `cargo fmt --all --check`, Clippy, `cargo test --workspace --locked` |
| `fixtures/` | the Rust and the `src/` checks (frontend tests import `expected.json` files) |
| Core message catalog (`model/message.rs`) | the Rust and the `src/` checks |
| `Cargo.toml`, `Cargo.lock`, `deny.toml` | the Rust checks and `cargo deny check`; for `deny.toml` also the script tests |
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, frontend tool configuration | the `src/` checks and `pnpm audit` |
| `.github/` | YAML syntax; report that the workflow itself has not run |
| `scripts/`, `.githooks/`, `docs/docs-watch/*.json`, `about.toml`, `third-party/` | `node --test scripts/local-checks.test.mjs scripts/docs-watch.test.mjs scripts/third-party-licenses.test.mjs` |
| `LICENSE`, `NOTICE`, `.gitignore`, `.claude/*.json` | none |
| `rust-toolchain.toml`, anything not listed | everything |

Platform-specific code (`#[cfg(...)]`) additionally needs Clippy for the other targets, see [docs/onboarding.md](docs/onboarding.md), section 5. Commands and details of the workflows are in sections 5 and 6 there.

## Commands

```bash
cargo fmt --all
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
cargo run -p inspector-cli -- scan --agent demo     # CLI with example data
pnpm typecheck && pnpm lint && pnpm test
pnpm check:changes                                  # checks that match the change
pnpm tauri dev                                      # GUI
pnpm dev:demo                                       # GUI in the browser with example data
```

If `cargo` is not on the `PATH`, run `. "$HOME/.cargo/env"` first. Install tools or packages only after asking, in cloud environments too.

## Releases

When the maintainer asks for a release, follow [docs/release-process.md](docs/release-process.md). The pushed tag starts the build, and **the release is published automatically** when all jobs succeed.

Cloud sessions cannot push tags. After the version change is merged, give the maintainer this command with the values filled in. It works in any folder:

```bash
gh api repos/rphki/ai-agent-access-inspector/git/refs -f ref=refs/tags/vX.Y.Z -f sha=<full SHA on main>
```

Never offer a prefilled `releases/new` link: it publishes an empty release at once, the download links of the websites (`releases/latest/download/…`) then lead nowhere, and the workflow fails because the release already exists.

## Rules

- **Never modify agent configuration.** The tool only reads.
- **Scanners access the system only through `ScanContext`**, never `std::env` or the real home directory directly. Paths are target paths of the scanned system (`analysis::path::TargetPath`, never `std::path` logic, which follows the host); files are read via `context.host_path(...)`.
- **Scanners never fail as a whole.** Problems become `Diagnostic`s.
- **Privacy:** read only the keys a scanner needs; never output secrets (MCP `env`, `headers`, tokens). When inspecting the maintainer's local configuration for research, look at structure and key names only, not values.
- **Undocumented sources** are marked `heuristic` and get at most medium confidence. They may add access but never make it look smaller.
- **Texts:** user-facing texts in `inspector-core` are never plain strings but `Message`s with a key from the English catalog (`model/message.rs`). Only the GUI is translated (German, English), the CLI is English only. After changing the catalog, regenerate `src/locales/en.json` with `UPDATE_EXPECT=1 cargo test -p inspector-core gui_catalog` and add the German text to `src/locales/de.json`.
- **Fixtures** contain invented paths and values only. `fixtures/*/*/expected.json` are reviewed expectations: after an intended scanner change, regenerate with `UPDATE_EXPECT=1 cargo test -p inspector-core --test claude_code_fixtures` (or `codex_fixtures`, `mistral_vibe_fixtures`) and review the diff before committing.
- **Dependencies in `inspector-core`** are added sparingly.
- **Security check:** a change to what is read, shown, opened or exported needs a security check, recorded in [docs/security-checks.md](docs/security-checks.md).

## Language and commits

- **English** for everything written into the repository: documentation, code, comments, CLI output, commit messages, pull requests, issues. Conversation with the maintainer may be in German.
- Commit messages: imperative English subject line (≤ 72 characters), blank line, bullet list of changes.
- Commits use the repository-local GitHub noreply address; do not change the git identity.

## Working style

- **Fast inner loop:** `cargo check`, then targeted tests (`cargo test -p <crate> --test <name>` or a name filter). Run the checks that match the change once at the end of a step, before a commit.
- **Be economical:** the maintainer's usage limit is tight. Take the smallest route that fulfils the request, and fix problems in a targeted way instead of rewriting.
- **Large or generated files** (such as the license list) and long logs never go into the context. Evaluate them with a script that prints only counts, errors and a few sample lines; keep other command output short (`-q`, `| tail`).
- **Checks run once** before the pull request. Repeat them only after a change or a failure.
- **Manual tests are spot checks:** two buttons and a few files are enough. With local AI models, use only the small model and don't repeat the test with a large one.
- **Ask before costly extra steps** (full builds on all systems, analysis of third-party source code, extensive research): say in one sentence what the step brings and wait for a yes.
- **New task, new session.** Don't continue a long session with a new topic.
- **Claude models:** Sonnet with medium effort for routine implementation; Opus or higher effort for architecture decisions and hard problems (chosen per session in the app).

@ARCHITECTURE.md
