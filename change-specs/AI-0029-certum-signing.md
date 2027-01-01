---
status: accepted
updated: 2027-01-01
---

# AI-0029: Sign the Windows installer with Certum

- **Type:** Change

## Summary

The maintainer signs the Windows installer of a draft release on the Mac with one command and a six-digit code. This replaces AI-0026, which relied on Microsoft Artifact Signing.

## Motivation

Certum's certificate for open source is made for individuals and costs less. Signing with it on GitHub would need the seed of all codes as a secret there, which is permanent access to the signature.

## Scope

Windows only. The certificate is only for free open source software. SmartScreen may still warn at first, until enough people have downloaded the app.

## Behaviour

- GitHub builds without a signature and calls the draft UNSIGNED.
- `scripts/sign-windows.sh` signs the program, the plugins of the installer, the uninstaller and the installer, replaces the installer in the draft and removes the word from the title. It never publishes.
- With a published version as argument it only writes a signed copy into the downloads folder.

## Technical approach

The command takes the program out of the installer that GitHub built and packs it again with `tauri bundle` at the same commit. Jsign signs with Certum's cloud. Jsign only accepts the seed, so the command logs in itself and stores the login where Jsign keeps its own. It also renews `SHA256SUMS`. The secrets for Microsoft are gone from the workflow.

## Acceptance criteria

- [x] With a test certificate and an imitation of Certum's server, all parts are signed (on Linux).
- [ ] The command works on the Mac with the real certificate.
- [ ] Windows names the publisher, and installing, starting and uninstalling work.

## Open

- With the first signed release: update the notes about unsigned Windows builds in `README.md`, `SECURITY.md`, `SPEC.md`, `docs/threat-model.md` and `docs/roadmap.md`.
