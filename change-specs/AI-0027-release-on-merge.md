---
status: implemented
updated: 2026-12-30
---

# AI-0027: Release on merge

- **Type:** Change

## Summary

Merging a new version starts the release by itself. It ends in a draft that the maintainer publishes with one click. The app does not change.

## Motivation

A release needed a pushed tag, which cloud sessions cannot push, and was published without a last look.

## Behaviour

- A merge into `main` that changes the version starts the release workflow. Other merges do not.
- Started by hand, the workflow only checks and builds, unless `draft` is ticked.
- The workflow never publishes. Publishing the draft creates the tag, which starts nothing else.
- In the draft, files can still be replaced, for example by a signed Windows installer.

## Acceptance criteria

- [x] The version check starts a release for a new version only.
- [x] `AGENTS.md` tells agents which links to give the maintainer.
- [x] The next version is released this way.
