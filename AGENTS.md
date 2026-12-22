# AGENTS.md

Guidance for all coding agents (Claude Code, Codex, Cursor and others) in this repository. Read [CLAUDE.md](CLAUDE.md) as well: it holds the project overview, layout, commands and rules, and they apply to every agent.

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

Combine the rows that apply. If in doubt, run everything.

| Change | Checks |
|---|---|
| Only Markdown or `docs/` | none |
| `src/` | `pnpm typecheck && pnpm lint && pnpm test`, `pnpm build` |
| `src/locales/` | the `src/` checks and `cargo test -p inspector-core gui_catalog` |
| `crates/`, `src-tauri/`, `fixtures/` | `cargo fmt --all --check`, Clippy, `cargo test --workspace --locked` |
| Core message catalog (`model/message.rs`) | the Rust and the `src/` checks |
| `Cargo.toml`, `Cargo.lock`, `deny.toml` | the Rust checks and `cargo deny check` |
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, frontend tool configuration | the `src/` checks and `pnpm audit` |
| `rust-toolchain.toml`, anything not listed | everything |
| `.github/workflows/` | check the YAML syntax; report that the workflow itself has not run |

Platform-specific code (`#[cfg(...)]`) additionally needs Clippy for the other targets, see [docs/onboarding.md](docs/onboarding.md), section 5. Commands and details of the workflows are in sections 5 and 6 there.
