# AI-0016: About window as a dialog

- **Status:** Implemented
- **Type:** Change

## Summary
The About window gets the layout, texts and behaviour that all of the maintainer's applications share: a dialog in the main window with icon and photo.

## Motivation
The window of [AI-0015](AI-0015-about-licenses.md) differs from the one in the maintainer's other applications.

## Scope
- In: dialog, texts, photo and its license, the related documents.
- Out: the license list itself and how it is built.

## Behaviour
See [SPEC.md](../SPEC.md#about-window).

## Technical approach
The menu entry sends the event `about`, the frontend shows the dialog. The second window and its capability are removed.

## Privacy and security
See [security-checks.md](../docs/security-checks.md).

## Decisions
- The license list stays a list of libraries that open one by one, instead of one long text, because it is easier to search and faster to show.

## Acceptance criteria
- [x] Name, version, icon, photo and the agreed texts appear in both languages, with fixed line breaks.
- [x] Esc and a click beside the dialog close it; there is no close button and no focus ring.
- [x] The licenses open in the same dialog, with *Back*.
- [x] Checked in a debug build on macOS.
- [ ] License list checked in a release build.
- [ ] Checked on Windows and Linux.
