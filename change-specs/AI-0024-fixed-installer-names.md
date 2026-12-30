---
status: implemented
updated: 2026-12-30
---

# AI-0024: Fixed installer names

- **Type:** Change

## Summary

Every release also contains the three GUI installers under names without the version, so that a link can always lead to the latest one.

## Motivation

`releases/latest/download/<name>` leads to the newest release, but only finds a file with exactly that name. The websites link to the installers directly.

## Behaviour

- Additional files: `ai-agent-access-inspector-mac.dmg`, `ai-agent-access-inspector-windows-setup.exe`, `ai-agent-access-inspector-linux.deb`. The files with the version in the name stay.
- `0.x` versions are published as normal releases. The workflow marked them as pre-releases, which GitHub leaves out of `releases/latest`; 0.7.0 and 0.7.1 are no longer marked. Only versions with a suffix such as `1.0.0-beta.1` are pre-releases now.

## Acceptance criteria

- [x] The copies are made before `SHA256SUMS`, so it lists them.
- [x] A missing installer stops the release before it is published.
- [ ] Seen in the next release.

## Doc updates

`README.md`, `CHANGELOG.md` and `docs/release-process.md`.
