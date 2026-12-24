# AI-0003: Access tree

- **Status:** Implemented
- **Type:** Feature

## Summary
The GUI shows one compressed tree of the folders agents have access to, and details only for the selected folder. It replaces the overview, the results table with its filters and the long detail view.

## Motivation
The GUI was too complex and off-putting. It listed findings; users want to know who may do what where. The application is a permission inspector, not a file explorer, so the view follows the access rights and not the directory structure.

## Scope
- In: the GUI, computed from the existing scan report.
- Out: scanners, data model, CLI, export, backend commands; a Cursor scanner.

## Behaviour
See [SPEC.md](../SPEC.md#gui).

## Technical approach
`src/access.ts` turns a `ScanReport` into an `AccessView` without UI code: the tree, the entry for the whole computer and the findings that are not in the tree. Every finding ends up in exactly one of these places; a test checks this for the fixtures.

- **Access at a folder** combines the findings there with those of the folders above. Deny beats ask, ask beats allow. For Codex a grant below a deny rule wins, and in a permission profile the most specific entry decides.
- **Rules of a project** restrict only grants of that project. Sandbox settings do not restrict file tools.
- **Compression:** levels that neither grant nor branch are merged into one label. `/Users`, the home directory and drives are no groups. A folder with the same access as the one above it is folded into that one.
- **Home directory:** derived from the paths of the agents' configuration (`/Users/…`, `/home/…`, `C:\Users\…`), so the backend still does not send it. If it is not recognised, paths are shown in full.

## Decisions
- *Whole computer* is an entry of its own. Without it the tree would look safer than the configuration is, because shells, MCP servers and Codex's sandbox reach beyond the folders shown.
- Nothing disappears silently: missing folders, ineffective rules, pure restrictions, rules without a fixed folder and temporary folders are listed under *Not in the tree*.
- Project folders of WebStorm, IntelliJ and others need no special rules; the grouping finds them.
- Dropped: filters, status, scope and confidence as separate fields, copying the path or a finding as JSON. The JSON export still contains everything.

## Acceptance criteria
- One tree for all agents; folders without access appear only as groups.
- Selecting an entry shows who has which access; the configuration sources are one click away.
- Every finding of the report can be reached in the GUI.

## Open questions
- Try the view with a real, larger configuration; the limit up to which the tree starts fully open (20 entries) is a guess.

## Doc updates
`SPEC.md`, `ARCHITECTURE.md`, `README.md` with new screenshots, `CHANGELOG.md`, `docs/security-checks.md`.
