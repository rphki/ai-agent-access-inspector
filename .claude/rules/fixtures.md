---
paths:
  - "fixtures/**"
---
# Fixtures

- Invented names, paths and values only; never copy from a real configuration.
- Do not edit `expected.json` by hand. Regenerate it with `UPDATE_EXPECT=1 cargo test -p inspector-core --test claude_code_fixtures` (or `codex_fixtures`, `mistral_vibe_fixtures`), then review every line of the diff: it must follow from the intended change.
- Frontend tests and the GUI demo import some `expected.json` files, so the `src/` checks apply too.
