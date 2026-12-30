import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checksFor } from "./local-checks.mjs";

const SCRIPT = fileURLToPath(new URL("local-checks.mjs", import.meta.url));
const RUST = ["rust-fmt", "rust-clippy", "rust-test", "catalog"];
const WEB = ["web-types", "web-lint", "web-test", "web-build"];

test("selects checks by file", () => {
  const cases = {
    "README.md": [],
    "docs/images/gui.png": [],
    "docs/docs-watch/codex.json": ["scripts"],
    ".claude/settings.json": [],
    "src-tauri/icons/LICENSE": [],
    "src/App.tsx": WEB,
    "src/locales/de.json": [...WEB, "catalog"],
    "crates/inspector-core/src/read.rs": RUST,
    "src-tauri/tauri.conf.json": RUST,
    "crates/inspector-core/src/model/message.rs": [...RUST, ...WEB],
    "fixtures/codex/mcp/expected.json": [...RUST, ...WEB],
    "fixtures/claude-code/x/system/CLAUDE.md": [...RUST, ...WEB],
    "crates/inspector-core/Cargo.toml": [...RUST, "cargo-deny"],
    "pnpm-lock.yaml": [...WEB, "npm-audit"],
    ".github/workflows/ci.yml": ["yaml"],
    "deny.toml": [...RUST, "cargo-deny", "scripts"],
    "about.toml": ["scripts"],
    "third-party/components.json": ["scripts"],
    ".githooks/pre-push": ["scripts"],
  };
  for (const [path, expected] of Object.entries(cases)) assert.deepEqual(checksFor(path), expected, path);
  for (const path of ["rust-toolchain.toml", "new/file.xyz"]) assert.equal(checksFor(path).length, 12, path);
});

/** A repository with `origin/main` and fake tools that log their calls. */
function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), "local-checks-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, "repo");
  const bin = join(root, "bin");
  const log = join(root, "log");
  mkdirSync(repo);
  mkdirSync(bin);
  for (const tool of ["cargo", "pnpm", "rustc"]) {
    writeFileSync(join(bin, tool), `#!/bin/sh\necho "${tool} $*" >> "${log}"\n[ ! -e "${root}/fail" ]\n`);
    chmodSync(join(bin, tool), 0o755);
  }
  const env = { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}`, HOME: root };
  for (const key of Object.keys(env)) if (key.startsWith("GIT_")) delete env[key];
  const git = (...args) => execFileSync("git", args, { cwd: repo, env, encoding: "utf8" }).trim();
  const write = (path, text = "x") => {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  };
  const commit = (path, text) => {
    write(path, text);
    git("add", "-A");
    git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", path);
    return git("rev-parse", "HEAD");
  };
  const script = (args, input = "") => spawnSync("node", [SCRIPT, ...args], { cwd: repo, env, input, encoding: "utf8" });
  const selected = (mode, input) => script([mode, "--list"], input).stdout.split("\n").filter(Boolean);
  const calls = () => {
    const lines = existsSync(log) ? readFileSync(log, "utf8").split("\n").filter(Boolean) : [];
    rmSync(log, { force: true });
    return lines.filter((line) => !line.startsWith("rustc"));
  };
  git("init", "-q", "-b", "main");
  commit("README.md");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  return { root, git, write, commit, script, selected, calls };
}
const options = { skip: process.platform === "win32" && "the fake tools are shell scripts" };

test("selects by mode", options, (t) => {
  const { git, write, commit, selected } = sandbox(t);
  assert.deepEqual(selected("review"), []);
  write("src/App.tsx");
  assert.deepEqual(selected("review"), WEB);
  assert.deepEqual(selected("commit"), [], "not staged");
  git("add", "-A");
  assert.deepEqual(selected("commit"), ["web-types", "web-lint"]);

  const zero = "0".repeat(40);
  const tip = commit("deny.toml");
  assert.deepEqual(selected("push", `refs/heads/x ${tip} refs/heads/x ${zero}\n`), [...RUST, ...WEB, "scripts", "cargo-deny"]);
  assert.deepEqual(selected("push", `(delete) ${zero} refs/heads/x ${tip}\n`), []);
  assert.deepEqual(selected("stop"), [...RUST, ...WEB, "scripts"], "no audits");

  git("update-ref", "-d", "refs/remotes/origin/main");
  assert.equal(selected("review").length, 12, "unknown base");
});

test("reuses a result until an input changes", options, (t) => {
  const { root, write, script, calls } = sandbox(t);
  write("src/App.tsx");
  assert.equal(script(["review"]).status, 0);
  assert.equal(calls().length, 4);
  write("README.md", "changed");
  assert.match(script(["review"]).stderr, /unchanged web-types/);
  assert.deepEqual(calls(), []);
  script(["all"]); // fails here: the sandbox has no scripts/ to test
  assert.equal(calls().filter((line) => line.startsWith("pnpm")).length, 5, "`all` runs everything again");
  assert.match(script(["review"]).stderr, /unchanged web-types/, "results of another mode count");
  assert.deepEqual(calls(), []);
  write("src/App.tsx", "changed");
  writeFileSync(join(root, "fail"), "");
  assert.equal(script(["review"]).status, 1);
  assert.equal(calls().length, 4);
  rmSync(join(root, "fail"));
  assert.equal(script(["review"]).status, 0);
  assert.equal(calls().length, 4, "a failure is not reused");
});

test("the stop hook reports a failure once per turn", options, (t) => {
  const { root, write, script } = sandbox(t);
  write("src/App.tsx");
  writeFileSync(join(root, "fail"), "");
  assert.equal(script(["stop"], '{"stop_hook_active":false}').status, 2);
  assert.equal(script(["stop"], '{"stop_hook_active":true}').status, 0);
});
