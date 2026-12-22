---
paths:
  - "crates/inspector-core/src/model/message.rs"
  - "src/locales/**"
---
# Texts and translations

- `CATALOG` in `model/message.rs` is sorted by key. `src/locales/en.json` is generated from it, never edited by hand: `UPDATE_EXPECT=1 cargo test -p inspector-core gui_catalog`.
- Every key in `en.json` needs a German text in `de.json`, every key in `ui.en.json` one in `ui.de.json`, with the same `{placeholders}`.
- Changing the meaning of a key or removing it is a change of the export format (`docs/findings-model.md`, section 5).
