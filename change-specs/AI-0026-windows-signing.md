---
status: superseded
updated: 2027-01-01
---

# AI-0026: Signed Windows installer

- **Type:** Change
- **Superseded by:** [AI-0029](AI-0029-certum-signing.md)

## Summary

The Windows installer of a release is signed with a certificate from Microsoft Artifact Signing, so that Windows names the publisher.

## Motivation

The websites link to the installers directly. AI-0025 did the same for macOS.

## Scope

The GUI installer only. The command line tool stays unsigned for now. SmartScreen may still warn at first, until enough people have downloaded the app. No certificate avoids that.

## Behaviour

- With the credentials as repository secrets, the release workflow signs the program, the plugins of the installer, the uninstaller and the installer.
- Without them, the build stays unsigned, with a warning in the run.
- With only some of them, or if the finished installer fails the check, the release stops.

## Technical approach

`scripts/sign-windows.sh` passes a `signCommand` for `signtool` to the Tauri build and then checks the installer. Only the step that builds the Windows installer receives the secrets. The provider is one part of the script. If Microsoft does not accept the maintainer's business, a certificate from another provider can replace it.

## Acceptance criteria

- [ ] The workflow without secrets still builds all installers.
- [ ] The workflow with secrets produces an installer that passes `signtool verify /pa`.

## Open

- The maintainer creates the account and stores the credentials as secrets.
- With the first signed release: update the notes about unsigned Windows builds in `README.md`, `SECURITY.md`, `SPEC.md`, `docs/threat-model.md` and `docs/roadmap.md`.

## Doc updates

`docs/release-process.md` and `CHANGELOG.md`.
