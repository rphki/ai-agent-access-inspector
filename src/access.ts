// The access view (SPEC.md, Access tree): one compressed tree of the folders
// agents have access to, computed from the findings of all scanners. No UI code.
//
// Every finding ends up in exactly one of three places: on a folder of the
// tree, on the entry for the whole computer, or in `hidden` with a reason.
import type { Finding, OperatingSystem, ScanReport, Warning } from "./types/report";

/** 0: no access, 1: after a prompt, 2: without a prompt. */
export type Level = 0 | 1 | 2;

export interface Subject {
  agentId: string;
  agentName: string;
  /** Set for an MCP server the agent starts. */
  mcpServer: string | null;
  /** Set for a plugin of the agent. */
  plugin: string | null;
}

/** What one agent or MCP server may do at a location. */
export interface Access {
  subject: Subject;
  read: Level;
  write: Level;
  /** Last folder name of the parent folder the access comes from, if there is no rule here. */
  inheritedFrom: string | null;
  /** Set if this is access through shell commands. */
  shell: boolean;
  /** Patterns, if only matching files are covered. */
  patterns: string[];
  /** Set if there is no access beyond the patterns. */
  onlyPatterns: boolean;
  /** Places below that the agent may read but not change. */
  readOnly: string[];
  /** Places below that the agent may not read. */
  blocked: string[];
  /** Set by `history.ts` if this differs from the state before. */
  change?: AccessChange;
}

export interface AccessChange {
  more: boolean;
  less: boolean;
  /** The access before; `null` if there was none. */
  was: Access | null;
  /** The access is gone; `read` and `write` say what it was. */
  gone: boolean;
}

export interface Location {
  id: string;
  path: string;
  isFile: boolean;
  access: Access[];
  /** Findings that explain the access, including the restrictions. */
  findings: Finding[];
  /** Findings for folders below with the same access, which get no entry of their own. */
  folded: Finding[];
  attention: boolean;
  /** Set by `history.ts`: no access any more, only shown as removed. */
  gone?: "removed" | "missing";
}

export interface TreeNode {
  id: string;
  label: string;
  /** `null` for a folder that only groups others. */
  location: Location | null;
  children: TreeNode[];
}

export const HIDDEN_REASONS = ["missing", "notEffective", "restriction", "noFolder", "temporary"] as const;
export type HiddenReason = (typeof HIDDEN_REASONS)[number];

export interface AccessView {
  tree: TreeNode[];
  /** Access that is not limited to a folder; `null` if there is none. */
  computer: Location | null;
  hidden: Record<HiddenReason, Finding[]>;
  /** Home directory, if the report shows one. */
  home: string | null;
}

export const COMPUTER_ID = "computer";

const NO_PROMPT_MODES = ["acceptEdits", "auto", "bypassPermissions"];
const WORKING_DIRECTORY_KEYS = ["finding.knownProject", "finding.additionalDirectory"];
const TEMPORARY_KEYS = ["finding.codex.slashTmp", "finding.codex.tmpdir"];
const SHELL_KEYS = [
  "finding.unsandboxedShell",
  "finding.sandboxedShell",
  "finding.mistralVibe.shell.allow",
  "finding.mistralVibe.shell.ask",
  "finding.mistralVibe.shell.classified",
  "finding.mistralVibe.sandbox.default",
];
/** Rules that bind shell commands only, not the agent's file tools. */
const SANDBOX_RULE = /^finding\.(?:mistralVibe\.)?sandbox\./;
const HOME = /^(?:\/(?:Users|home)\/[^/]+|[A-Za-z]:\\Users\\[^\\]+)(?=[\\/]|$)/;

// --- Paths -----------------------------------------------------------------

/** Splits an absolute path; the first segment is the root (`/`, `C:` or a share). */
export function segments(path: string): string[] {
  const share = /^\\\\[^\\/]+[\\/][^\\/]+/.exec(path)?.[0];
  if (share) {
    return [share, ...path.slice(share.length).split(/[\\/]/).filter(Boolean)];
  }
  if (path.startsWith("/")) {
    return ["/", ...path.split("/").filter(Boolean)];
  }
  return path.split(/[\\/]/).filter(Boolean);
}

function join(parts: string[]): string {
  if (parts[0] === "/") {
    return `/${parts.slice(1).join("/")}`;
  }
  return parts.length === 1 && parts[0].endsWith(":") ? `${parts[0]}\\` : parts.join("\\");
}

export const startsWith = (path: string[], prefix: string[]) =>
  prefix.length <= path.length && prefix.every((part, index) => part === path[index]);

/** Shortens the home directory to `~`. */
export function tildify(path: string, home: string | null): string {
  if (home && path.startsWith(home) && (path.length === home.length || /[\\/]/.test(path[home.length]))) {
    return `~${path.slice(home.length)}`;
  }
  return path;
}

/** The home directory is not part of a report; agents keep their configuration there. */
export function findHome(report: ScanReport): string | null {
  for (const result of report.results) {
    const files = result.findings.map((finding) => finding.source.file);
    for (const path of [...result.detection.evidence, ...files]) {
      const home = path && HOME.exec(path)?.[0];
      if (home) {
        return home;
      }
    }
  }
  return null;
}

// --- Findings ----------------------------------------------------------------

interface Entry {
  finding: Finding;
  /** Segments for display and for comparison (case-insensitive except on Linux). */
  parts: string[];
  key: string[];
}

const isDeny = (finding: Finding) => finding.effect === "deny";
const isGrant = (finding: Finding) =>
  finding.effect === "allow" ||
  finding.effect === "ask" ||
  (finding.effect === "notApplicable" && finding.status === "observed");

function isEffective(finding: Finding): boolean {
  if (finding.status === "blocked" || finding.status === "unknown") {
    return false;
  }
  // Codex may not run on this device at all.
  if (finding.warnings.some((w) => w.message.key === "warning.codex.localSessionsOff")) {
    return false;
  }
  // On a finding for everything the warning is about the sandbox setting, and
  // with `notAllowedByRequirements` the finding already shows the fallback.
  return (
    finding.target.patternKind === "everything" ||
    !finding.warnings.some(
      (w) => w.kind.type === "notEffective" && w.message.key !== "warning.codex.notAllowedByRequirements",
    )
  );
}

function subjectOf(finding: Finding): Subject {
  return {
    agentId: finding.agentId,
    agentName: finding.agentName,
    mcpServer: finding.subject.kind === "mcpServer" ? finding.subject.name : null,
    plugin: finding.explanation.key === "finding.codex.plugin" ? finding.explanation.args.plugin : null,
  };
}

export const subjectId = (subject: Subject) =>
  JSON.stringify([subject.agentId, subject.mcpServer, subject.plugin]);
export const subjectIdOf = (finding: Finding) => subjectId(subjectOf(finding));

const covers = (finding: Finding, kind: "read" | "write") =>
  finding.access === kind || finding.access === "readWrite";

/** Rules in a project's settings only apply while the agent works in that project. */
function ruleApplies(rule: Entry, grant: Entry, os: OperatingSystem): boolean {
  const { finding } = rule;
  if (subjectIdOf(finding) !== subjectIdOf(grant.finding) || SANDBOX_RULE.test(finding.explanation.key)) {
    return false;
  }
  if (finding.scope !== "project" && finding.scope !== "projectLocal") {
    return true;
  }
  const file = finding.source.file;
  if (finding.agentId === "mistral-vibe") {
    // Vibe loads the `.vibe/config.toml` at or above the folder it works in, none from below.
    return file !== null && startsWith(grant.key, comparable(segments(file), os).slice(0, -2));
  }
  return (
    file === grant.finding.source.file || (file !== null && startsWith(comparable(segments(file), os), grant.key))
  );
}

export const comparable = (parts: string[], os: OperatingSystem) =>
  os === "linux" ? parts : parts.map((part) => part.toLowerCase());

/** The part of a rule from its first wildcard on, e.g. `**\/*.env`. */
function patternOf(finding: Finding): string {
  const raw = finding.target.raw.replace(/^\w+\((.*)\)$/, "$1");
  const parts = raw.split(/^[A-Za-z]:\\/.test(raw) ? /[\\/]/ : "/");
  const first = parts.findIndex((part) => /[*?[{!]/.test(part));
  return parts.slice(Math.max(first, 0)).join("/");
}

function levels(finding: Finding, modes: Map<string, string>, refusing: Set<string>): { read: Level; write: Level } {
  const level: Level = finding.effect === "ask" ? 1 : 2;
  const key = finding.explanation.key;
  const read: Level = covers(finding, "read") ? level : 0;
  let write: Level = covers(finding, "write") ? level : 0;
  if (WORKING_DIRECTORY_KEYS.includes(key) && write) {
    const mode = modes.get(finding.agentId) ?? "default";
    write = NO_PROMPT_MODES.includes(mode) ? 2 : refusing.has(finding.agentId) ? 0 : 1;
  }
  return { read, write };
}

const needsAttention = (findings: Finding[]) =>
  findings.some((f) => f.warnings.some((w) => w.severity === "medium" || w.severity === "high"));

const max = (values: Level[]) => values.reduce<Level>((a, b) => (b > a ? b : a), 0);

/** Warnings about the rules at the location itself, without repetitions. */
export function locationWarnings(location: Location): Warning[] {
  const seen = new Set<string>();
  return location.findings
    .filter((f) => location.id === COMPUTER_ID || (f.target.basePath && join(segments(f.target.basePath)) === location.path))
    .flatMap((f) => f.warnings)
    .filter((w) => w.severity !== "info" && !seen.has(w.message.text) && seen.add(w.message.text));
}

// --- View --------------------------------------------------------------------

export function accessView(report: ScanReport): AccessView {
  const os = report.operatingSystem;
  const home = findHome(report);
  const modes = new Map<string, string>();
  /** Agents that refuse where they would otherwise ask. */
  const refusing = new Set<string>();
  for (const { scanner, summary } of report.results) {
    for (const { key, value } of summary) {
      if (key === "permissionMode") modes.set(scanner.id, value.args.value);
      if (key === "prompts" && value.key === "value.refused") refusing.add(scanner.id);
    }
  }
  const levelsOf = (finding: Finding) => levels(finding, modes, refusing);

  const hidden: AccessView["hidden"] = { missing: [], notEffective: [], restriction: [], noFolder: [], temporary: [] };
  const everything: Finding[] = [];
  const grants: Entry[] = [];
  const rules: Entry[] = [];
  for (const finding of report.results.flatMap((result) => result.findings)) {
    const { basePath, patternKind } = finding.target;
    if (!isEffective(finding)) {
      hidden.notEffective.push(finding);
    } else if (patternKind === "everything") {
      everything.push(finding);
    } else if (!basePath) {
      hidden.noFolder.push(finding);
    } else if (finding.pathState.existence === "missing") {
      hidden.missing.push(finding);
    } else if (TEMPORARY_KEYS.includes(finding.explanation.key)) {
      hidden.temporary.push(finding);
    } else {
      const parts = segments(basePath);
      const entry = { finding, parts, key: comparable(parts, os) };
      if (isGrant(finding)) grants.push(entry);
      // Mistral Vibe has no rules that ask: "ask" is the access without an allow rule.
      if (!isGrant(finding) || (finding.effect === "ask" && finding.agentId !== "mistral-vibe")) rules.push(entry);
    }
  }

  /** Denied for `grant` at `key`. For Codex a more specific grant beats a deny rule above it. */
  const denied = (kind: "read" | "write", grant: Entry, key: string[]) =>
    rules.some(
      (rule) =>
        isDeny(rule.finding) &&
        covers(rule.finding, kind) &&
        rule.finding.target.patternKind !== "glob" &&
        startsWith(key, rule.key) &&
        (grant.finding.agentId !== "codex" || startsWith(rule.key, grant.key)) &&
        ruleApplies(rule, grant, os),
    );
  const asks = (kind: "read" | "write", grant: Entry, key: string[]) =>
    rules.some(
      (rule) =>
        rule.finding.effect === "ask" &&
        covers(rule.finding, kind) &&
        rule.finding.target.patternKind !== "glob" &&
        startsWith(key, rule.key) &&
        ruleApplies(rule, grant, os),
    );

  function accessAt(key: string[]): { access: Access[]; used: Finding[] } {
    const bySubject = new Map<string, Entry[]>();
    for (const grant of grants) {
      const here = grant.key.length === key.length;
      if (startsWith(key, grant.key) && (here || grant.finding.target.patternKind !== "glob")) {
        const id = subjectIdOf(grant.finding);
        bySubject.set(id, [...(bySubject.get(id) ?? []), grant]);
      }
    }
    const access: Access[] = [];
    const used: Finding[] = [];
    for (let entries of bySubject.values()) {
      const deepest = Math.max(...entries.map((e) => e.key.length));
      const own = entries.filter((e) => e.key.length === key.length);
      // In a permission profile the most specific entry decides, also to narrow access.
      if (entries.some((e) => e.key.length === deepest && e.finding.explanation.key.startsWith("finding.codex.profile."))) {
        entries = entries.filter((e) => e.key.length === deepest);
      }
      const level = (kind: "read" | "write", from: Entry[]) =>
        max(
          from.map((e) => {
            const granted = levelsOf(e.finding)[kind];
            if (!granted || denied(kind, e, key)) return 0;
            return asks(kind, e, key) ? 1 : granted;
          }),
        );
      const full = entries.filter((e) => e.finding.target.patternKind !== "glob");
      const globs = entries.filter((e) => e.finding.target.patternKind === "glob");
      const basis = full.length > 0 ? full : globs;
      const read = level("read", basis);
      const write = level("write", basis);
      const unclear = basis.some((e) => e.finding.access === "unknown" || e.finding.access === "execute");
      if (!read && !write && !unclear) {
        continue;
      }
      const extra = globs.filter((e) => full.length === 0 || level("read", [e]) > read || level("write", [e]) > write);
      const nearest = entries.find((e) => e.key.length === deepest)!;
      access.push({
        subject: subjectOf(nearest.finding),
        read,
        write,
        inheritedFrom: own.length === 0 ? nearest.parts[nearest.parts.length - 1] : null,
        shell: false,
        patterns: [...new Set(extra.map((e) => patternOf(e.finding)))],
        onlyPatterns: full.length === 0,
        readOnly: [],
        blocked: [],
      });
      used.push(...entries.map((e) => e.finding));
    }
    access.sort(bySubjectName);
    return { access, used };
  }

  // Folders from the top down. One with the same access as the folder above it
  // adds nothing and is folded into that one.
  const kept: { key: string[]; parts: string[]; own: Finding[]; location: Location }[] = [];
  const places = new Map<string, Entry[]>();
  for (const grant of grants) {
    const id = grant.key.join("\0");
    places.set(id, [...(places.get(id) ?? []), grant]);
  }
  const sorted = [...places].sort(([, a], [, b]) => a[0].key.length - b[0].key.length);
  for (const [id, entries] of sorted) {
    const { key, parts } = entries[0];
    const own = entries.map((e) => e.finding);
    const { access, used } = accessAt(key);
    if (access.length === 0) {
      hidden.restriction.push(...own);
      continue;
    }
    hidden.restriction.push(...own.filter((finding) => !used.includes(finding)));
    const parent = nearestAbove(kept, key);
    if (parent && !needsAttention(own) && sameAccess(access, parent.location.access)) {
      parent.location.folded.push(...own);
      continue;
    }
    kept.push({
      key,
      parts,
      own,
      location: {
        id,
        path: join(parts),
        isFile: own.some((f) => f.pathState.kind === "file"),
        access,
        findings: used,
        folded: [],
        attention: needsAttention(own),
      },
    });
  }

  // Restrictions belong to the nearest folder above in which the agent has access.
  for (const rule of rules) {
    const { finding } = rule;
    if (finding.effect === "ask") {
      continue;
    }
    const glob = finding.target.patternKind === "glob";
    const covering = kept.filter(
      ({ key, location }) =>
        startsWith(key, rule.key) && grants.some((g) => location.findings.includes(g.finding) && ruleApplies(rule, g, os)),
    );
    const above = kept
      .filter(({ key }) => startsWith(rule.key, key) && (glob || key.length < rule.key.length))
      .filter(({ location }) =>
        grants.some((g) => location.findings.includes(g.finding) && ruleApplies(rule, g, os)),
      )
      .sort((a, b) => b.key.length - a.key.length)[0];
    const row = above?.location.access.find((a) => subjectId(a.subject) === subjectIdOf(finding));
    if (isDeny(finding) && row) {
      const below = rule.parts.slice(above.key.length).join("/");
      const name = glob ? [below, patternOf(finding)].filter(Boolean).join("/") : below;
      const list = covers(finding, "read") ? row.blocked : row.readOnly;
      if (!list.includes(name)) list.push(name);
      above.location.findings.push(finding);
    } else if (isDeny(finding) && !glob && covering.length > 0) {
      covering.forEach(({ location }) => location.findings.push(finding));
    } else {
      hidden.restriction.push(finding);
    }
  }

  /** What the sandbox hides from the shell commands of an agent. */
  const hiddenFromShell = (subject: Subject) => [
    ...new Set(
      rules
        .filter(({ finding }) => isDeny(finding) && covers(finding, "read") && SANDBOX_RULE.test(finding.explanation.key))
        .filter(({ finding }) => finding.scope !== "project" && finding.scope !== "projectLocal")
        .filter(({ finding }) => subjectIdOf(finding) === subjectId(subject))
        .map(({ parts }) => tildify(join(parts), home)),
    ),
  ];

  return { tree: treeOf(kept.map((place) => place.location), os, home), computer: computerAccess(everything, levelsOf, hiddenFromShell), hidden, home };
}

export function bySubjectName(a: Access, b: Access): number {
  const rank = (s: Subject) => (s.mcpServer ? 1 : s.plugin ? 2 : 0);
  const name = (s: Subject) => `${s.agentName} ${s.mcpServer ?? s.plugin ?? ""}`;
  return rank(a.subject) - rank(b.subject) || name(a.subject).localeCompare(name(b.subject));
}

function nearestAbove<T extends { key: string[] }>(places: T[], key: string[]): T | undefined {
  return places
    .filter((place) => place.key.length < key.length && startsWith(key, place.key))
    .sort((a, b) => b.key.length - a.key.length)[0];
}

function sameAccess(a: Access[], b: Access[]): boolean {
  return (
    a.length === b.length &&
    a.every((access) => {
      const other = b.find((o) => subjectId(o.subject) === subjectId(access.subject));
      return (
        other?.read === access.read &&
        other.write === access.write &&
        access.patterns.length === 0 &&
        other.patterns.length === 0
      );
    })
  );
}

function computerAccess(
  findings: Finding[],
  levelsOf: (f: Finding) => { read: Level; write: Level },
  hiddenFromShell: (subject: Subject) => string[],
): Location | null {
  if (findings.length === 0) {
    return null;
  }
  const bySubject = new Map<string, Finding[]>();
  for (const finding of findings) {
    const id = subjectIdOf(finding);
    bySubject.set(id, [...(bySubject.get(id) ?? []), finding]);
  }
  const access = [...bySubject.values()].map((own): Access => ({
    subject: subjectOf(own[0]),
    read: max(own.map((f) => levelsOf(f).read)),
    write: max(own.map((f) => levelsOf(f).write)),
    inheritedFrom: null,
    shell: own.every((f) => SHELL_KEYS.includes(f.explanation.key)),
    patterns: [],
    onlyPatterns: false,
    readOnly: [],
    // Everything else on the list also reaches these places.
    blocked: own.every((f) => f.explanation.key === "finding.sandboxedShell") ? hiddenFromShell(subjectOf(own[0])) : [],
  }));
  return {
    id: COMPUTER_ID,
    path: "",
    isFile: false,
    access: access.sort(bySubjectName),
    findings,
    folded: [],
    attention: needsAttention(findings),
  };
}

// --- Tree --------------------------------------------------------------------

interface Place {
  key: string[];
  parts: string[];
  location: Location;
}

export const locationKey = (path: string, os: OperatingSystem) => comparable(segments(path), os);

export function treeOf(locations: Location[], os: OperatingSystem, home: string | null): TreeNode[] {
  const places = locations.map((location) => {
    const parts = segments(location.path);
    return { key: comparable(parts, os), parts, location };
  });
  return buildTree(places, home === null ? null : comparable(segments(home), os));
}

/** Nests the places by path; levels that neither grant nor branch are merged into one label. */
function buildTree(places: Place[], home: string[] | null): TreeNode[] {
  const level = (under: string[], candidates: Place[], labelFrom: number): TreeNode[] => {
    const branches = new Map<string, Place[]>();
    for (const place of candidates) {
      const next = place.key[under.length];
      branches.set(next, [...(branches.get(next) ?? []), place]);
    }
    return [...branches.values()].flatMap((branch): TreeNode[] => {
      let key = [...under, branch[0].key[under.length]];
      const here = () => branch.find((place) => place.key.length === key.length);
      while (!here() && new Set(branch.map((place) => place.key[key.length])).size === 1) {
        key = branch[0].key.slice(0, key.length + 1);
      }
      const place = here();
      const below = branch.filter((other) => other !== place);
      const isHome = home !== null && key.length === home.length && startsWith(key, home);
      const aboveHome = home !== null && startsWith(home, key);
      if (!place && (key.length === 1 || aboveHome)) {
        // The root, a drive, /Users and the home directory do not help as groups.
        return level(key, below, isHome ? key.length : 0);
      }
      const parts = branch[0].parts.slice(0, key.length);
      const inHome = home !== null && key.length > home.length && startsWith(key, home);
      const from = labelFrom || (inHome ? home.length : 0);
      return [
        {
          id: place?.location.id ?? key.join("\0"),
          label: isHome ? "~" : from ? parts.slice(from).join(parts[0] === "/" ? "/" : "\\") : join(parts),
          location: place?.location ?? null,
          children: level(key, below, key.length),
        },
      ];
    });
  };
  const inHome = (node: TreeNode) => (/^([/\\]|[A-Za-z]:)/.test(node.label) ? 1 : 0);
  const sort = (nodes: TreeNode[]): TreeNode[] =>
    nodes
      .map((node) => ({ ...node, children: sort(node.children) }))
      .sort((a, b) => inHome(a) - inHome(b) || a.label.localeCompare(b.label));
  return sort(level([], places, 0));
}

export function allNodes(tree: TreeNode[]): TreeNode[] {
  return tree.flatMap((node) => [node, ...allNodes(node.children)]);
}

export const hasMore = (location: Location | null) => location?.access.some((a) => a.change?.more) ?? false;
export const hasLess = (location: Location | null) => location?.access.some((a) => a.change?.less) ?? false;
const isChanged = (location: Location | null) => hasMore(location) || hasLess(location);

/** Up to this many entries the whole tree starts open. */
const OPEN_LIMIT = 20;

/** Branches that start open: all in a small tree, otherwise those with something to look at. */
export function initiallyOpen(tree: TreeNode[]): string[] {
  const nodes = allNodes(tree);
  return nodes
    .filter((node) => node.children.length > 0)
    .filter((node) => nodes.length <= OPEN_LIMIT || allNodes(node.children).some((n) => n.location?.attention || isChanged(n.location)))
    .map((node) => node.id);
}
