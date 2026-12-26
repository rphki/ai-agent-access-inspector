// Builds the list of third-party licenses that is shipped with the
// application (third-party/README.md). Fails if a license is unknown or not
// approved, or if a license text is missing.
//
//   node scripts/third-party-licenses.mjs gui          for the About window
//   node scripts/third-party-licenses.mjs cli <file>   text file for the CLI archives
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GUI_OUTPUT = join(ROOT, "src", "generated", "third-party-licenses.json");
const MANIFESTS = { gui: "src-tauri/Cargo.toml", cli: "crates/inspector-cli/Cargo.toml" };
// Development tools that put code of their own into the built frontend.
const BUNDLER_PACKAGES = ["vite", "rolldown"];
const LICENSE_FILE = /^(licen[sc]e|copying|copyright|notice|unlicense)/i;

/** The licenses between `<key> = [` and `]` of about.toml or deny.toml. */
export function acceptedLicenses(toml, key) {
  const list = toml.match(new RegExp(`^${key} = \\[$([\\s\\S]*?)^\\]`, "m"))?.[1];
  if (!list) throw new Error(`No list "${key}" found`);
  return [...list.replace(/#.*$/gm, "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

/** Whether an SPDX expression can be fulfilled with approved licenses only. */
export function isAccepted(expression, accepted) {
  const tokens = expression.match(/[()]|[^\s()]+/g) ?? [];
  let at = 0;
  const term = () => {
    if (tokens[at] === "(") {
      at += 1;
      const inner = either();
      if (tokens[at++] !== ")") throw new Error();
      return inner;
    }
    let id = tokens[at++];
    if (!id || ["AND", "OR", "WITH", ")"].includes(id)) throw new Error();
    if (tokens[at] === "WITH") {
      id += ` WITH ${tokens[at + 1]}`;
      at += 2;
    }
    return accepted.includes(id);
  };
  const both = () => {
    let result = term();
    while (tokens[at] === "AND") {
      at += 1;
      result = term() && result;
    }
    return result;
  };
  const either = () => {
    let result = both();
    while (tokens[at] === "OR") {
      at += 1;
      result = both() || result;
    }
    return result;
  };
  try {
    return either() && at === tokens.length;
  } catch {
    return false; // not a valid expression, so the license is unknown
  }
}

/** The copyright lines of license texts, without the templates in them. */
export function copyrightLines(texts) {
  const lines = texts
    .flatMap((text) => text.split("\n"))
    .map((line) => line.replace(/^[\s/*#>-]+/, "").trim())
    .filter((line) => /^(copyright\b.*(\d{4}|\(c\)|©)|(\(c\)|©) ?.*\d{4}|copyright (the|by) )/i.test(line))
    .filter((line) => !/[[{<](yyyy|year)|copyright (notice|owner|holder|license)|copyright \(c\) *$/i.test(line));
  return [...new Set(lines)];
}

const normalized = (text) => text.replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").replace(/^\n+|\s+$/g, "");

/** License and notice files in the folder of a package. */
function licenseFiles(folder) {
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && LICENSE_FILE.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .map((name) => normalized(readFileSync(join(folder, name), "utf8")))
    .filter(Boolean);
}

const textFile = (name) => normalized(readFileSync(join(ROOT, "third-party", "texts", name), "utf8"));
const run = (command, args) =>
  // pnpm is a .cmd file on Windows.
  execFileSync(command, args, {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "inherit"],
    shell: process.platform === "win32" && command === "pnpm",
  });

/** Text from third-party/texts for a crate that is published without one. */
export function missingText(name, missingTexts) {
  const matches = (pattern) => (pattern.endsWith("*") ? name.startsWith(pattern.slice(0, -1)) : name === pattern);
  return Object.entries(missingTexts).find(([, crates]) => crates.some(matches))?.[0] ?? null;
}

function crates(program, missingTexts) {
  const folder = mkdtempSync(join(tmpdir(), "third-party-"));
  try {
    const output = join(folder, "about.json");
    const config = ["--locked", "--fail", "-c", join(ROOT, "about.toml"), "-m", join(ROOT, MANIFESTS[program])];
    run("cargo", ["about", "generate", ...config, "--format", "json", "-o", output]);
    const about = JSON.parse(readFileSync(output, "utf8"));
    return about.crates
      .map((entry) => entry.package)
      .filter((crate) => crate.source !== null) // our own crates
      .map((crate) => {
        const replacement = missingText(crate.name, missingTexts);
        let texts = licenseFiles(dirname(crate.manifest_path));
        if (!texts.length && replacement) texts = [textFile(replacement)];
        if (!texts.length) {
          // Found by cargo-about elsewhere in the package. Without a path it
          // is only a template that names no copyright holder.
          texts = about.licenses
            .filter((l) => l.source_path && l.used_by.some((u) => u.crate.id === crate.id))
            .map((l) => normalized(l.text));
        }
        return {
          name: crate.name,
          version: crate.version,
          license: crate.license ?? "",
          authors: crate.authors,
          source: `https://crates.io/crates/${crate.name}/${crate.version}`,
          texts,
        };
      });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function npmPackages() {
  const byLicense = JSON.parse(run("pnpm", ["licenses", "list", "--prod", "--json"]));
  const folders = Object.values(byLicense).flatMap((packages) => packages.flatMap((p) => p.paths));
  folders.push(...BUNDLER_PACKAGES.map((name) => bundlerFolder(name)));
  return folders.map((folder) => {
    const manifest = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
    const texts = licenseFiles(folder)
      // Vite appends the licenses of packages that only run during the build.
      .map((text) => text.split(/^# Licenses of bundled dependencies/m)[0].trim());
    return {
      name: manifest.name,
      version: manifest.version,
      license: manifest.license ?? "",
      authors: [],
      source: `https://www.npmjs.com/package/${manifest.name}/v/${manifest.version}`,
      texts,
    };
  });
}

function bundlerFolder(name) {
  // Rolldown is a dependency of Vite and not linked into node_modules itself.
  const from = name === "vite" ? ROOT : bundlerFolder("vite");
  return dirname(createRequire(join(from, "package.json")).resolve(`${name}/package.json`));
}

/** The standard library is part of every Rust program, but not of Cargo.lock. */
function rustStandardLibrary() {
  const version = run("rustc", ["--version"]).split(" ")[1];
  const file = join(run("rustc", ["--print", "sysroot"]).trim(), "share", "doc", "rust", "COPYRIGHT-library.html");
  return {
    name: "Rust Standard Library",
    version,
    license: "MIT OR Apache-2.0",
    authors: ["The Rust Project Developers"],
    source: "https://github.com/rust-lang/rust",
    texts: [htmlText(readFileSync(file, "utf8"))],
  };
}

export function htmlText(html) {
  const entities = { lt: "<", gt: ">", quot: '"', amp: "&", apos: "'" };
  return normalized(
    html
      .replace(/<head>[\s\S]*?<\/head>/i, "")
      // Without a regular expression, so that no "<" can be left over from broken markup.
      .split("<")
      .map((part, index) => (index ? part.slice(part.indexOf(">") + 1) : part))
      .join("")
      .replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (match, decimal, hex, name) =>
        decimal ? String.fromCodePoint(decimal) : hex ? String.fromCodePoint(parseInt(hex, 16)) : (entities[name] ?? match),
      ),
  ).replace(/\n{3,}/g, "\n\n");
}

function otherComponents(program, components, libraries) {
  return components
    .filter((component) => component.programs.includes(program))
    .map(({ name, version, versionOfCrate, license, text, source }) => ({
      name,
      version: versionOfCrate ? libraries.find((l) => l.name === versionOfCrate).version : version,
      license,
      authors: [],
      source,
      texts: [textFile(text)],
    }));
}

/** Checks all entries and stores each license text only once. */
export function assemble(entries, accepted) {
  const problems = [];
  const texts = [];
  const libraries = entries
    .map(({ authors, ...entry }) => {
      const label = `${entry.name} ${entry.version}`.trim();
      if (!isAccepted(entry.license, accepted)) problems.push(`${label}: license "${entry.license}" is not approved`);
      if (!entry.texts.length) problems.push(`${label}: no license text, add it to third-party/`);
      const copyright = copyrightLines(entry.texts);
      return {
        ...entry,
        copyright: copyright.length ? copyright : authors.map((author) => author.split("<")[0].trim()),
        texts: entry.texts.map((text) => {
          if (!texts.includes(text)) texts.push(text);
          return texts.indexOf(text);
        }),
      };
    })
    .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase(), "en") || a.version.localeCompare(b.version));
  if (problems.length) {
    throw new Error(`Third-party licenses need a decision (third-party/README.md):\n- ${problems.join("\n- ")}`);
  }
  return { libraries, texts };
}

/** The list as plain text, for the archives of the command line tool. */
export function asText({ libraries, texts }) {
  const parts = libraries.map((l) =>
    [
      "=".repeat(80),
      `${l.name} ${l.version}`.trim(),
      `License: ${l.license}`,
      ...l.copyright,
      `Source: ${l.source}`,
      "",
      l.texts.map((index) => texts[index]).join(`\n\n${"-".repeat(80)}\n\n`),
    ].join("\n"),
  );
  return `Third-party software in the AI Agent Access Inspector\n\n${parts.join("\n\n")}\n`;
}

function main([program, output]) {
  if (!(program in MANIFESTS) || (program === "cli") !== Boolean(output)) {
    throw new Error("Usage: third-party-licenses.mjs gui | cli <file>");
  }
  const accepted = acceptedLicenses(readFileSync(join(ROOT, "about.toml"), "utf8"), "accepted");
  const manual = JSON.parse(readFileSync(join(ROOT, "third-party", "components.json"), "utf8"));
  const libraries = crates(program, manual.missingTexts);
  if (program === "gui") libraries.push(...npmPackages());
  libraries.push(rustStandardLibrary(), ...otherComponents(program, manual.components, libraries));
  const list = assemble(libraries, accepted);
  const file = output ? resolve(output) : GUI_OUTPUT;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, output ? asText(list) : JSON.stringify(list));
  console.log(`${list.libraries.length} third-party entries written to ${file}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
