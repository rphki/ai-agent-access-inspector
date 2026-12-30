---
status: implemented
updated: 2026-12-30
---

# AI-0028: Remove the command line tool

- **Type:** Change

## Summary

The application is only a desktop application. Releases no longer contain the command line tool, and nothing replaces it. Version 0.7.3 is the last one with it.

## Motivation

Nobody used it. It cost four extra builds per release, was not signed and needed its own list of licenses.

## Scope

- Removed: the crate `inspector-cli` with its tests, the job that built the archives, the license list for them, and what only it used: `clap`, musl, and the option to hide informational diagnostics in Markdown reports.
- Kept: the demo scanner, fixtures and `find_scanner`, which the tests of the core use. The GUI and its exports do not change.

## Acceptance criteria

- [x] The workspace builds and all tests pass without the crate.
- [x] A release contains only the installers and `SHA256SUMS`.
- [x] The documentation no longer mentions the tool, except in the changelog, older specs and records of earlier checks.
