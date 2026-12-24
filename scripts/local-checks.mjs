// Runs the local checks that match a change (AGENTS.md, "Local checks by
// change"). A check that passed is skipped until one of its inputs changes.
//
//   node scripts/local-checks.mjs review|all|commit|push|stop [--list]
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const RUBY_YAML = 'require "yaml"; ARGV.each { |f| YAML.parse_file(f) }';

// Checks of one lane run one after another, the lanes in parallel. `needs`
// probes an optional tool. Results of `network` checks are never reused.
const CHECKS = {
  "rust-fmt": { lane: "rust", fast: true, run: ["cargo", "fmt", "--all", "--check"] },
  "rust-clippy": {
    lane: "rust",
    fast: true,
    run: ["cargo", "clippy", "--workspace", "--all-targets", "--locked", "-q", "--", "-D", "warnings"],
  },
  "rust-test": { lane: "rust", run: ["cargo", "test", "--workspace", "--locked", "-q"] },
  catalog: { lane: "rust", run: ["cargo", "test", "-p", "inspector-core", "--locked", "-q", "gui_catalog"] },
  "web-types": { lane: "web", fast: true, run: ["pnpm", "typecheck"] },
  "web-lint": { lane: "web", fast: true, run: ["pnpm", "lint"] },
  "web-test": { lane: "web", run: ["pnpm", "test"] },
  "web-build": { lane: "web", run: ["pnpm", "build"] },
  scripts: { lane: "other", run: ["node", "--test", "scripts/local-checks.test.mjs", "scripts/docs-watch.test.mjs", "scripts/third-party-licenses.test.mjs"] },
  yaml: { lane: "other", needs: ["ruby", "--version"], run: ["ruby", "-e", RUBY_YAML] },
  "cargo-deny": { lane: "other", network: true, needs: ["cargo", "deny", "--version"], run: ["cargo", "deny", "check"] },
  "npm-audit": { lane: "other", network: true, run: ["pnpm", "audit"] },
};
const ALL = Object.keys(CHECKS);
const RUST = ["rust-fmt", "rust-clippy", "rust-test", "catalog"];
const WEB = ["web-types", "web-lint", "web-test", "web-build"];

/** Checks that a changed file needs. Unknown files need everything. */
export function checksFor(path) {
  const name = path.split("/").at(-1);
  if (path.startsWith("fixtures/")) return [...RUST, ...WEB];
  if (/^docs\/docs-watch\/.*\.json$/.test(path)) return ["scripts"];
  if (name.endsWith(".md") || path.startsWith("docs/")) return [];
  if (["LICENSE", "NOTICE", ".gitignore"].includes(name)) return [];
  if (/^\.claude\/[^/]+\.json$/.test(path)) return [];
  if (/^\.github\/.+\.ya?ml$/.test(path)) return ["yaml"];
  if (path === "about.toml" || path.startsWith("third-party/")) return ["scripts"];
  if (/^(scripts|\.githooks)\//.test(path)) return ["scripts"];
  if (["Cargo.toml", "Cargo.lock"].includes(name) || path === "deny.toml") {
    return [...RUST, "cargo-deny", ...(path === "deny.toml" ? ["scripts"] : [])];
  };
  if (/^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|tsconfig.*\.json|[^/]+\.config\.[jt]s)$/.test(path)) {
    return [...WEB, "npm-audit"];
  }
  if (path === "crates/inspector-core/src/model/message.rs") return [...RUST, ...WEB];
  if (path.startsWith("src/locales/")) return [...WEB, "catalog"];
  if (path.startsWith("src/") || path === "index.html") return WEB;
  if (/^(crates|src-tauri)\//.test(path)) return RUST;
  return ALL;
}

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
const list = (...args) => git(...args).split("\0").filter(Boolean);
const diff = (...args) => list("diff", "--name-only", "--no-renames", "-z", ...args, "--");
const workingTree = () => [...diff(), ...list("ls-files", "--others", "--exclude-standard", "-z")];

/** Files changed since the branch left `origin/main`, or `null` if unknown. */
function branch(tip) {
  try {
    return diff(git("merge-base", "origin/main", tip).trim(), tip);
  } catch {
    console.error("No common commit with origin/main: selecting all checks.");
    return null;
  }
}

/** Changed files (`null`: unknown), and files that differ from what is committed or pushed. */
function changes(mode, input) {
  if (mode === "commit") return { files: diff("--cached"), differing: workingTree() };
  if (mode === "push") {
    // One line per ref: <local ref> <local commit> <remote ref> <remote commit>
    const tips = input
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split(" ")[1])
      .filter((id) => !/^0+$/.test(id)); // deleted ref
    const parts = tips.map((id) => branch(`${id}^{commit}`));
    return {
      files: parts.includes(null) ? null : parts.flat(),
      differing: tips.length ? [...tips.flatMap((id) => diff(`${id}^{commit}`)), ...workingTree()] : [],
    };
  }
  const committed = branch("HEAD");
  return { files: committed && [...committed, ...diff("--cached"), ...workingTree()], differing: [] };
}

function select(mode, input) {
  if (mode === "all") return { checks: ALL, differing: [] };
  const { files, differing } = changes(mode, input);
  const wanted = new Set(files ? files.flatMap(checksFor) : ALL);
  const checks = ALL.filter(
    (c) => wanted.has(c) && !(mode === "commit" && !CHECKS[c].fast) && !(mode === "stop" && CHECKS[c].network),
  );
  return { checks, differing: differing.filter((f) => checksFor(f).some((c) => checks.includes(c))) };
}

// Hooks started from a graphical client may lack cargo. The GIT_* variables
// of a hook must not reach the checks, because tests use Git repositories.
function childEnv() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  const cargo = join(homedir(), ".cargo", "bin");
  if (existsSync(cargo)) env.PATH = `${env.PATH ?? ""}${delimiter}${cargo}`;
  return env;
}

const shell = process.platform === "win32"; // pnpm is a .cmd file there
const output = ([command, ...args]) => {
  const result = spawnSync(command, args, { encoding: "utf8", env: childEnv(), shell });
  return result.status === 0 ? result.stdout : null;
};

/** One hash per check over the contents of its files and the tool versions. */
function fingerprints(checks) {
  const tools = [process.platform, process.arch, process.version, process.env.RUSTFLAGS ?? ""];
  if (existsSync("node_modules/.modules.yaml")) tools.push(readFileSync("node_modules/.modules.yaml", "utf8"));
  const rustc = checks.some((c) => CHECKS[c].lane === "rust") && output(["rustc", "-vV"]);
  // A key must not depend on which other checks were selected.
  const seed = (c) => JSON.stringify([CHECKS[c].run, tools, CHECKS[c].lane === "rust" && rustc]);
  const hashes = new Map(checks.map((c) => [c, createHash("sha256").update(seed(c))]));
  for (const file of new Set(list("ls-files", "-co", "--exclude-standard", "-z").sort())) {
    const needed = checksFor(file).filter((c) => hashes.has(c));
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!needed.length || !stat || stat.isDirectory()) continue;
    const content = stat.isSymbolicLink() ? readlinkSync(file) : readFileSync(file);
    const entry = createHash("sha256").update(content).digest("hex");
    for (const c of needed) hashes.get(c).update(`${JSON.stringify(file)}${entry}`);
  }
  return Object.fromEntries([...hashes].map(([c, hash]) => [c, hash.digest("hex")]));
}

function runCheck(check) {
  const args = [...CHECKS[check].run];
  if (check === "yaml") args.push(...list("ls-files", "-z", "--", ".github/*.yml", ".github/*.yaml").filter(existsSync));
  return new Promise((done) => {
    const child = spawn(args[0], args.slice(1), { env: childEnv(), shell, stdio: ["ignore", "pipe", "pipe"] });
    let text = "";
    child.stdout.on("data", (data) => (text += data));
    child.stderr.on("data", (data) => (text += data));
    child.on("error", (error) => done({ ok: false, text: error.message }));
    child.on("close", (code) => done({ ok: code === 0, text }));
  });
}

/** Runs the selected checks. Returns whether none failed. */
async function run(mode, checks) {
  const cache = resolve(git("rev-parse", "--git-path", "local-checks").trim());
  mkdirSync(cache, { recursive: true });
  const before = fingerprints(checks);
  const reusable = (c) => {
    const file = join(cache, c);
    return mode !== "all" && !CHECKS[c].network && existsSync(file) && readFileSync(file, "utf8") === before[c];
  };
  const result = { passed: [], unchanged: [], unavailable: [], failed: [] };
  const pending = [];
  for (const c of checks) {
    if (reusable(c)) result.unchanged.push(c);
    else if (CHECKS[c].needs && output(CHECKS[c].needs) === null) result.unavailable.push(c);
    else pending.push(c);
  }
  const lanes = Object.values(Object.groupBy(pending, (c) => CHECKS[c].lane));
  await Promise.all(
    lanes.map(async (lane) => {
      for (const c of lane) {
        rmSync(join(cache, c), { force: true });
        const { ok, text } = await runCheck(c);
        result[ok ? "passed" : "failed"].push(c);
        if (!ok) console.error(`--- ${c} failed\n${text.trim().split("\n").slice(-60).join("\n")}\n`);
      }
    }),
  );
  // Remember a result only if its inputs stayed the same while checking.
  const after = result.passed.length ? fingerprints(checks) : {};
  for (const c of result.passed) {
    if (!CHECKS[c].network && after[c] === before[c]) writeFileSync(join(cache, c), after[c]);
  }
  const parts = Object.entries(result).filter(([, names]) => names.length);
  console.error(`Local checks: ${parts.map(([label, names]) => `${label} ${names.join(", ")}`).join(" | ")}`);
  return result.failed.length === 0;
}

async function main([mode, option]) {
  if (!["review", "all", "commit", "push", "stop"].includes(mode)) {
    throw new Error("Usage: local-checks.mjs review|all|commit|push|stop [--list]");
  }
  const input = ["push", "stop"].includes(mode) ? readFileSync(0, "utf8") : "";
  process.chdir(git("rev-parse", "--show-toplevel").trim());
  const { checks, differing } = select(mode, input);
  if (option === "--list") {
    console.log(checks.join("\n"));
    return 0;
  }
  if (!checks.length) {
    console.error("Local checks: none needed");
    return 0;
  }
  if (differing.length) {
    console.error(`Warning: checking the files on disk, which differ from this ${mode}: ${differing.join(", ")}`);
  }
  if (await run(mode, checks)) return 0;
  if (mode !== "stop") return 1;
  // Exit code 2 sends Claude Code back to work once; the second time the turn may end.
  if (JSON.parse(input || "{}").stop_hook_active) return 0;
  console.error("Fix the failed checks. If the change is unfinished on purpose or not yours, say so and stop.");
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => (process.exitCode = code),
    (error) => {
      console.error(error.message);
      process.exitCode = 1;
    },
  );
}
