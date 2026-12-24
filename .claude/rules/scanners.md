---
paths:
  - "crates/inspector-core/src/scanners/**"
  - "crates/inspector-core/src/read.rs"
  - "crates/inspector-core/src/redact.rs"
---
# Working on a scanner

- The specification (`docs/claude-code-scanner.md`, `docs/codex-scanner.md`, `docs/mistral-vibe-scanner.md`) comes first: read the matching section, and change it together with the code.
- Read files only through `read.rs` and the `ScanContext`. A newly read file or key also belongs in `docs/privacy.md` and needs an entry in `docs/security-checks.md`.
- Cover new behaviour with a fixture, including an invented secret where the source can contain one.
- Changed parsing logic raises the scanner's `parserVersion`.
