---
status: implemented
updated: 2026-12-30
---

# FIX-0001: Check a DMG that shows a license

- **Type:** Fix

## Symptom

The release build for macOS fails without a message after the app has been signed and notarized.

## Cause

`licenseFile` in `tauri.conf.json` makes the DMG ask for consent to the license. `scripts/sign-macos.sh` mounts the DMG to check the app in it. Nobody answers on a build machine, so `hdiutil` gives up with code 1, and `-quiet` hides the reason.

## Fix

The script answers the question and shows the output of `hdiutil` if mounting fails.

## Acceptance criteria

- A DMG with a license can be mounted on a macOS runner with the new command, and one without a license too.
