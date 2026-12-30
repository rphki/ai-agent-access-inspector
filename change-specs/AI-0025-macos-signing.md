---
status: accepted
updated: 2026-12-30
---

# AI-0025: Signed macOS builds

- **Type:** Change

## Summary

The macOS app of a release is signed with an Apple Developer ID and notarized, so that it starts without a detour through the system settings.

## Motivation

The websites will link to the installers directly. A tool about security should also prove where it comes from.

## Scope

The macOS app only. The command line tool stays unsigned for now. Windows needs its own certificate and gets its own spec. The Linux package needs no signature.

## Behaviour

- With the Apple credentials as repository secrets, the release workflow signs and notarizes the app.
- Without them, everything stays as before (ad hoc signature), with a warning in the run.
- With only some of them, or if the finished app fails Apple's checks, the release stops.

## Technical approach

`scripts/sign-macos.sh` runs the Tauri build, which signs and notarizes by itself when it finds the credentials in its environment. Afterwards the script checks the app inside the DMG with `codesign`, `stapler` and `spctl`. Only the step that builds the macOS app receives the secrets.

## Acceptance criteria

- [ ] The workflow without secrets still builds all installers.
- [ ] The workflow with secrets produces a DMG whose app passes `spctl --assess`.

## Open

- The maintainer creates the certificate and the API key and stores them as secrets.
- With the first signed release: update the notes about unsigned builds in `README.md`, `SECURITY.md`, `SPEC.md`, `docs/threat-model.md` and `docs/roadmap.md`.

## Doc updates

`docs/release-process.md` and `CHANGELOG.md`.
