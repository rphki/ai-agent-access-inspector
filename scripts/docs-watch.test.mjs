import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { changedLines, compare, fingerprint, indexOf, linesOf, settingsOf } from "./docs-watch.mjs";

const FOLDER = new URL("../docs/docs-watch/", import.meta.url);

test("lines ignore link targets and layout", () => {
  assert.deepEqual(linesOf("a  [b](https://example.com/1)\n\n| - | - |\n"), ["a [b]"]);
  assert.deepEqual(linesOf("a [b](/moved)"), linesOf("a   [b](https://example.com/1)"));
});

test("settings below headings", () => {
  const page = [
    "### `box.enabled`",
    "Turn it on.",
    "* **Default**: `false`. Before 2.0, the default was `true`",
    "```json",
    "# `not.a.heading`",
    "```",
    "### Other",
    "text",
    "### `box.paths`",
    "* **Default**: unset, so nothing is allowed",
  ].join("\n");
  const settings = settingsOf("headings", page);
  assert.deepEqual([...settings.keys()], ["box.enabled", "box.paths"]);
  assert.equal(settings.get("box.enabled").default, "false");
  assert.equal(settings.get("box.paths").default, "unset, so nothing is allowed");
  assert.ok(!settings.get("box.enabled").lines.includes("text"));
});

test("settings in tables, named after their TOML table", () => {
  const page = [
    "### Top-level keys",
    "| Key | Type | Default | Description |",
    "|---|---|---|---|",
    '| `policy` | string | `"ask"` | `a` \\| `b` |',
    "### Servers (`[[servers]]`)",
    "| Key | Type | Default | Description |",
    "|---|---|---|---|",
    "| `command` | string |  | Command |",
    "The `[servers.auth]` table:",
    "",
    "| Key | Description |",
    "|---|---|",
    "| `type` | Kind |",
  ].join("\n");
  const settings = settingsOf("tables", page);
  assert.deepEqual([...settings.keys()], ["policy", "servers.command", "servers.auth.type"]);
  assert.equal(settings.get("policy").default, '"ask"');
  assert.equal(settings.get("servers.command").default, null);
});

test("settings in option objects, one file per heading", () => {
  const entry = (key, text) => `    {\n      key: "${key}",\n      type: "boolean",\n      description:\n        "${text}",\n    },`;
  const page = [
    "## `config.toml`",
    entry("mode", "The mode. Defaults to `false`."),
    "## `requirements.toml`",
    entry("mode", "Allowed."),
  ].join("\n");
  const settings = settingsOf("objects", page);
  assert.deepEqual([...settings.keys()], ["mode", "requirements.toml: mode"]);
  assert.equal(settings.get("mode").default, "false");
  assert.deepEqual(settings.get("mode").lines, ['type: "boolean",', 'description: "The mode. Defaults to `false`.",']);
});

test("a changed line is reported with its new text", () => {
  const recorded = fingerprint(["same", "old"]);
  assert.deepEqual(changedLines(recorded, ["same", "new"]), { added: ["new"], removed: 1 });
  assert.deepEqual(changedLines(recorded, ["old", "same"]), { added: [], removed: 0 });
});

test("compare finds new, changed, unread and removed settings and pages", () => {
  const found = (text, value = null) => ({ lines: [text], default: value });
  const state = {
    settings: {
      same: { default: null, lines: fingerprint(["same"]) },
      changed: { default: "true", lines: fingerprint(["changed"]) },
      unread: { default: "true" },
      removed: { default: null, lines: fingerprint(["removed"]) },
    },
    ignored: [{ reason: "display", settings: ["theme", "tui.*"] }],
    pages: { read: fingerprint(["a"]), edited: fingerprint(["a"]), unread: "" },
    otherPages: ["known"],
  };
  const docs = {
    settings: new Map([
      ["same", found("same")],
      ["changed", found("changed", "false")],
      ["unread", found("unread", "false")],
      ["theme", found("x")],
      ["tui.color", found("x")],
      ["tuition", found("x")],
    ]),
    pages: new Map([["read", ["a"]], ["edited", ["a", "b"]], ["unread", ["c"]]]),
    index: ["known", "new"],
  };
  const result = compare(state, docs);
  assert.deepEqual(result.newSettings.map((s) => s.key), ["tuition"]);
  assert.deepEqual(result.changed, [{ key: "changed", value: ["true", "false"], added: [], removed: 0 }]);
  assert.deepEqual(result.unread.map((s) => [s.key, s.value]), [["unread", ["true", "false"]]]);
  assert.deepEqual(result.removed, ["removed"]);
  assert.deepEqual(result.pages, [{ url: "edited", added: ["b"], removed: 0 }, { url: "unread", unread: true }]);
  assert.deepEqual(result.newPages, ["new"]);
});

test("the index lists unwatched pages on a topic", () => {
  const state = {
    index: { url: "https://example.com/llms.txt", scope: "https://example.com/docs", topics: "sandbox" },
    references: [{ url: "https://example.com/docs/reference.md" }],
    pages: {},
  };
  const index = [
    "- [Sandbox](/docs/box.md): text",
    "- [Reference](/docs/reference.md): sandbox",
    "- [Themes](/docs/themes.md): colours",
    "- [Blog](/blog/sandbox.md): text",
  ].join("\n");
  assert.deepEqual(indexOf(state, index), ["https://example.com/docs/box.md"]);
});

test("the recorded files are complete", () => {
  const files = readdirSync(FOLDER).filter((name) => name.endsWith(".json"));
  assert.ok(files.length >= 3);
  for (const name of files) {
    const state = JSON.parse(readFileSync(new URL(name, FOLDER), "utf8"));
    const ignored = state.ignored.flatMap((group) => group.settings);
    for (const [key, entry] of Object.entries(state.settings)) {
      assert.ok(["evaluated", "open"].includes(entry.status), `${name}: ${key}`);
      assert.ok(entry.status !== "open" || entry.issue, `${name}: ${key} is open without an issue`);
      assert.ok(!ignored.includes(key), `${name}: ${key} is recorded and ignored`);
    }
  }
});
