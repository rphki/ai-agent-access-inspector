# AI-0015: About window and third-party licenses

- **Status:** Implemented
- **Type:** Feature

## Summary
The GUI has an About window on all systems. Every release contains the licenses of all third-party libraries, and the build stops if one is not approved.

## Motivation
Only macOS had an About panel. The license texts of the libraries were missing from the releases, although most licenses require them.

## Scope
- In: About window and its menu entry, the license list for GUI and CLI, `NOTICE`, the README sections *Author* and *License*.
- Out: advertising anywhere else in the application.

## Behaviour
See [SPEC.md](../SPEC.md#about-window).

## Technical approach
See [third-party/README.md](../third-party/README.md) for the list and [ARCHITECTURE.md](../ARCHITECTURE.md) for the window.

## Privacy and security
See [security-checks.md](../docs/security-checks.md).

## Decisions
- AppImage and MSI are no longer built, because they contain parts under LGPL and MS-RL (decided by the maintainer on 2026-12-24). The NSIS installer uses zlib instead of LZMA, whose module is under the CPL.
- The window has its own capability without access to scans.
- The list is embedded in the frontend, so it needs neither a file nor a command.

## Acceptance criteria
- [x] The window shows name, icon, version and the agreed texts in both languages.
- [x] All links open in the default browser.
- [x] The list contains every crate in the dependency tree and every production npm package.
- [x] An unapproved license stops the build.
- [ ] Checked on macOS and Windows.
