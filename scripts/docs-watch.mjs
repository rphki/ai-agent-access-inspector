// Compares the vendors' documentation with the recorded state in
// docs/docs-watch/ (see the README there).
//
//   node scripts/docs-watch.mjs check [agent ...]
//   node scripts/docs-watch.mjs accept <agent> <setting | page URL> ...
//   node scripts/docs-watch.mjs accept <agent> --all
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const STATE = new URL("../docs/docs-watch/", import.meta.url);

/** Comparable lines of a Markdown text: no link targets, no layout. */
export function linesOf(text) {
  return text
    .split("\n")
    .map((line) => line.replace(/\]\([^)\s]*\)/g, "]").replace(/\s+/g, " ").trim())
    .filter((line) => /[\p{L}\p{N}]/u.test(line));
}

const hash = (line) => createHash("sha256").update(line).digest("hex").slice(0, 8);
/** Short hashes instead of the text: enough to tell which lines are new. */
export const fingerprint = (lines) => [...new Set(lines.map(hash))].join(" ");

const short = (text) => (text.length > 80 ? `${text.slice(0, 79)}…` : text);
/** The first code span of a default, or its text; `null` if not stated. */
function defaultOf(text) {
  const value = text?.trim();
  return value ? short(value.match(/^`+([^`]+)`+/)?.[1] ?? value) : null;
}

function add(settings, key, lines, value) {
  const known = settings.get(key);
  if (known) known.lines.push(...lines);
  else settings.set(key, { lines: [...lines], default: value });
}

// How each reference page describes its settings.
const FORMATS = {
  /** A heading with the setting's name in backticks, a "Default" list item. */
  headings(text) {
    const settings = new Map();
    let key = null;
    let body = [];
    const close = () => {
      const value = body.join("\n").match(/^\s*[*-] \*\*Default\*\*:(.*)$/m)?.[1];
      if (key) add(settings, key, linesOf(body.join("\n")), defaultOf(value));
    };
    let fenced = false;
    for (const line of text.split("\n")) {
      if (/^\s*```/.test(line)) fenced = !fenced;
      if (!fenced && /^#{1,6} /.test(line)) {
        close();
        key = line.match(/^#{2,4} `([^`]+)`\s*$/)?.[1] ?? null;
        body = [];
      } else body.push(line);
    }
    close();
    return settings;
  },
  /** Tables with the name in the first column, below a `[table]` name. */
  tables(text) {
    const settings = new Map();
    let table = "";
    let header = null;
    for (const line of text.split("\n")) {
      if (!line.startsWith("|")) {
        header = null;
        if (line.startsWith("#")) table = "";
        const names = [...line.matchAll(/`\[+([^\]`]+)\]+`/g)];
        if (names.length) table = `${names.at(-1)[1]}.`;
        continue;
      }
      const cells = line.split(/(?<!\\)\|/).slice(1, -1).map((cell) => cell.trim());
      if (!header) header = cells;
      const key = cells[0].match(/^`([^`]+)`/)?.[1];
      if (!key) continue;
      const value = header.indexOf("Default");
      add(settings, key.startsWith("[") ? key : table + key, linesOf(line), value < 0 ? null : defaultOf(cells[value]));
    }
    return settings;
  },
  /** `{ key: "…", type: "…", description: "…" }` entries, one file per heading. */
  objects(text) {
    const settings = new Map();
    let file = "";
    for (const part of text.split(/^(?=## )/m)) {
      const name = part.match(/^## `([^`]+)`/)?.[1];
      if (name) file = name === "config.toml" ? "" : `${name}: `;
      for (const [, body] of part.matchAll(/^ {4}\{\n([\s\S]*?)^ {4}\},?$/gm)) {
        const key = body.match(/^\s*key:\s*["'`](.+)["'`],?$/m)?.[1];
        const value = body.match(/default(?:s to|:| is)? `([^`]+)`/i)?.[1];
        // The description may stand on its own line, and the key is known.
        const text = body.replace(/^\s*key:.*\n/m, "").replace(/(description:)\s*\n/, "$1 ");
        if (key) add(settings, file + key, linesOf(text), defaultOf(value && `\`${value}\``));
      }
    }
    return settings;
  },
};
export const settingsOf = (format, text) => FORMATS[format](text);

/** Lines whose hash is not recorded, and the number of recorded lines gone. */
export function changedLines(recorded, lines) {
  const before = new Set(recorded.split(" "));
  const now = new Set(lines.map(hash));
  return {
    added: [...new Set(lines)].filter((line) => !before.has(hash(line))),
    removed: [...before].filter((entry) => !now.has(entry)).length,
  };
}

const matches = (pattern, key) => (pattern.endsWith("*") ? key.startsWith(pattern.slice(0, -1)) : key === pattern);

/** Everything in which the documentation differs from the recorded state. */
export function compare(state, docs) {
  const ignored = state.ignored.flatMap((group) => group.settings);
  const result = { newSettings: [], changed: [], unread: [], removed: [], pages: [], newPages: [] };
  for (const [key, found] of docs.settings) {
    const known = state.settings[key];
    if (!known) {
      if (!ignored.some((pattern) => matches(pattern, key))) result.newSettings.push({ key, ...found });
      continue;
    }
    const value = known.default !== undefined && known.default !== found.default ? [known.default, found.default] : null;
    if (!known.lines) result.unread.push({ key, value, ...found });
    else {
      const lines = changedLines(known.lines, found.lines);
      if (value || lines.added.length || lines.removed) result.changed.push({ key, value, ...lines });
    }
  }
  result.removed = Object.keys(state.settings).filter((key) => !docs.settings.has(key));
  for (const [url, recorded] of Object.entries(state.pages)) {
    const lines = docs.pages.get(url);
    if (!recorded) result.pages.push({ url, unread: true });
    else {
      const change = changedLines(recorded, lines);
      if (change.added.length || change.removed) result.pages.push({ url, ...change });
    }
  }
  result.newPages = docs.index.filter((url) => !state.otherPages.includes(url));
  return result;
}

const curl = promisify(execFile);
async function download(url) {
  // curl instead of fetch(), because it uses the system's proxy settings.
  const args = ["-sSfL", "--compressed", "--retry", "2", "--max-time", "60", "-w", "\n%{content_type}", url];
  const { stdout } = await curl("curl", args, { maxBuffer: 64 * 1024 * 1024 });
  const end = stdout.lastIndexOf("\n");
  if (/html/.test(stdout.slice(end))) throw new Error(`${url}: HTML instead of Markdown`);
  return stdout.slice(0, end);
}

/** Links of an llms.txt index whose entry mentions one of the topics. */
export function indexOf(state, text) {
  const topics = new RegExp(state.index.topics, "i");
  const watched = [...state.references.map((r) => r.url), ...Object.keys(state.pages)];
  const urls = text.split("\n").flatMap((line) => {
    const link = line.match(/\]\(([^)\s]+)\)/)?.[1];
    if (!link || !topics.test(line)) return [];
    const url = new URL(link, state.index.url).href;
    return url.startsWith(state.index.scope) && !watched.includes(url) ? [url] : [];
  });
  return [...new Set(urls)].sort();
}

async function readDocs(state) {
  const settings = new Map();
  const references = await Promise.all(state.references.map((r) => download(r.url)));
  state.references.forEach((reference, i) => {
    const found = settingsOf(reference.format, references[i]);
    // A new page layout must not look like "all settings removed".
    if (found.size < reference.atLeast) {
      throw new Error(`${reference.url}: only ${found.size} settings recognised, the page format may have changed`);
    }
    const topics = new RegExp(reference.topics ?? "", "i");
    for (const [key, value] of found) {
      if (key in state.settings || value.lines.some((line) => topics.test(line))) settings.set(key, value);
    }
  });
  const urls = Object.keys(state.pages);
  const texts = await Promise.all(urls.map(download));
  const index = indexOf(state, await download(state.index.url));
  if (!index.length && state.otherPages.length) throw new Error(`${state.index.url}: no pages recognised`);
  return { settings, pages: new Map(urls.map((url, i) => [url, linesOf(texts[i])])), index };
}

const quote = (lines) => lines.map((line) => `  > ${line.length > 1500 ? `${line.slice(0, 1500)}…` : line}`);
const defaults = (value) => (value ? `; default: recorded \`${value[0]}\`, documented \`${value[1]}\`` : "");

function report(state, r) {
  const out = [`# ${state.name}`, ""];
  const section = (title, entries) => entries.length && out.push(`## ${title} (${entries.length})`, "", ...entries.flat(), "");
  section(
    "New settings",
    r.newSettings.map((s) => [`- \`${s.key}\` (default: ${s.default ?? "not stated"})`, ...quote(s.lines.slice(0, 2))]),
  );
  section(
    "Changed settings",
    r.changed.map((s) => [`- \`${s.key}\`${defaults(s.value)}; ${s.removed} lines gone, new:`, ...quote(s.added)]),
  );
  section(
    "Recorded, but never compared with the documentation",
    r.unread.map((s) => [`- \`${s.key}\`${defaults(s.value)}`, ...quote(s.lines)]),
  );
  section("No longer documented", r.removed.map((key) => `- \`${key}\``));
  section(
    "Pages",
    r.pages.map((p) =>
      p.unread ? [`- ${p.url}: never compared, read the whole page`] : [`- ${p.url}: ${p.removed} lines gone, new:`, ...quote(p.added)],
    ),
  );
  section("New pages on a watched topic", r.newPages.map((url) => `- ${url}`));
  if (out.length === 2) out.push("No differences.", "");
  return out.join("\n");
}

const file = (agent) => new URL(`${agent}.json`, STATE);
const agents = () => readdirSync(STATE).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
const load = (agent) => JSON.parse(readFileSync(file(agent), "utf8"));

async function check(names) {
  let failed = false;
  for (const agent of names.length ? names : agents()) {
    try {
      const state = load(agent);
      console.log(report(state, compare(state, await readDocs(state))));
    } catch (error) {
      failed = true;
      console.log(`# ${agent}\n\nNOT CHECKED: ${error.message.trim()}\n`);
    }
  }
  return failed ? 1 : 0;
}

/** Records the documentation of the named settings and pages as reviewed. */
async function accept(agent, names) {
  const state = load(agent);
  const docs = await readDocs(state);
  const all = names[0] === "--all";
  const unknown = names.filter((n) => !all && !(n in state.settings && docs.settings.has(n)) && !(n in state.pages));
  if (!names.length || unknown.length) {
    console.error(unknown.length ? `Not recorded or not documented: ${unknown.join(", ")}` : "Name what was reviewed.");
    return 1;
  }
  for (const [key, entry] of Object.entries(state.settings)) {
    const found = docs.settings.get(key);
    if (found && (all || names.includes(key))) Object.assign(entry, { default: found.default, lines: fingerprint(found.lines) });
  }
  for (const url of Object.keys(state.pages)) {
    if (all || names.includes(url)) state.pages[url] = fingerprint(docs.pages.get(url));
  }
  if (all) state.otherPages = docs.index;
  writeFileSync(file(agent), `${JSON.stringify(state, null, 2)}\n`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2);
  if (command === "check") process.exitCode = await check(args);
  else if (command === "accept" && args.length) process.exitCode = await accept(args[0], args.slice(1));
  else {
    console.error(`Usage: node ${fileURLToPath(import.meta.url)} check [agent ...] | accept <agent> <name ...|--all>`);
    process.exitCode = 1;
  }
}
