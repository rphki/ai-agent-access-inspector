# AI-0021: Seven-day cooldown for dependency updates

- **Status:** Implemented
- **Type:** Change

## Summary
Dependabot proposes a new version only once it is seven days old. The app does not change.

## Motivation
Compromised or faulty releases are often withdrawn within days. Waiting keeps them out of the update pull requests. GitHub waits three days by default, a week leaves more room.

## Scope
- In: `cooldown` with `default-days: 7` for cargo, github-actions and npm in `.github/dependabot.yml`.
- Out: groups and ignore rules, they stay as they are.

## Decisions
- Security updates are not delayed, the cooldown applies to version updates only.

## Acceptance criteria
- All three entries contain the cooldown and the file is valid YAML.
- Semgrep no longer reports `dependabot-missing-cooldown`.

## Doc updates
docs/onboarding.md, section 6.2: one sentence about the cooldown.
