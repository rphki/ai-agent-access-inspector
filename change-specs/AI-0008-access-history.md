# AI-0008: Access history and review question

- **Status:** Implemented
- **Type:** Feature

## Summary
The GUI remembers earlier access states, marks what was added or removed and lets the user browse the states. Below warnings about wide access it asks whether the access is needed and offers a prompt for the agent.

## Motivation
After closing something the user wants to see that it is closed, and what else has changed since the last time. The app should help to get there without recommending settings that it would have to maintain for every agent version.

## Scope
- In: automatic states, comparison, browsing, deletion; the review question with prompt and documentation link.
- Out: recommended settings, a rating, changing configuration, a history in the CLI or in exports, tracking who changed something.

## Behaviour
See [History](../SPEC.md#history) and [Review question](../SPEC.md#review-question).

## Technical approach
- `src/history.ts` compares the computed access per place and subject. Finding ids are unsuitable, because they contain list positions: removing one rule changes the ids of the later ones.
- Access is compared including what comes from the nearest folder above, because folders with the same access as their parent have no entry of their own.
- `commands/history.rs` stores the states as typed JSON in the app's local data directory.

## Privacy and security
For the first time the GUI writes a file without a dialog. It holds paths in clear text, but no configuration contents or credentials. The frontend cannot choose the path, and the history does not widen which paths may be opened. The prompt contains only a cleaned path. See [privacy](../docs/privacy.md#7-history), [threat model](../docs/threat-model.md) and [security checks](../docs/security-checks.md).

## Decisions
- States are saved automatically and permanently instead of on request; the maintainer decided this knowing that the app stored nothing before.
- One file with at most 100 states; the oldest are dropped.
- Differences after an app update are shown, but grey and with a notice: the app version is used, because the parser versions are not raised with every rule change.
- An agent whose file is broken keeps its last valid access. Otherwise a typing error would look like closed access.
- The local instead of the roaming data directory, so that Windows does not copy the file to other computers.
- The question is closed by default and appears only below existing warnings, so that it does not nag.

## Open points
- Do not release before the known gaps of the scanners are closed.
- Try saving on macOS and Windows and copying on all three systems; saving was tried on Linux only.

## Acceptance criteria
- A scan without a difference saves nothing.
- Removed access is recognisable as such, also if only one of several agents lost it.
- A broken file, a deleted folder and an app update are not mistaken for closed access.
- An unreadable history is never overwritten.
- The history can be deleted in the app.

## Doc updates
`README.md`, `SPEC.md`, `ARCHITECTURE.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `docs/privacy.md`, `docs/threat-model.md`, `docs/security-checks.md`, `docs/adding-a-scanner.md`, `docs/roadmap.md`.
