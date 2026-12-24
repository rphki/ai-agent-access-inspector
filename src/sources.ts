// Where access comes from, in a few words per line (SPEC.md, Details). The
// exact position in the configuration is kept for the tooltip. No UI code.
import { segments, subjectId, subjectIdOf, tildify } from "./access";
import type { Access, Location, Subject } from "./access";
import { accessLabel, accessNotes, joinNames, subjectName } from "./components/labels";
import type { AccessLabel } from "./components/labels";
import type { Finding, FindingSource } from "./types/report";

type T = (key: string, args?: Record<string, string | number>) => string;

export interface SourceLine {
  id: string;
  title: string;
  /** Places it applies to, if not the selected one, and who set it. */
  detail: string;
  /** Configuration file as the report spells it; `null` if the finding is derived. */
  file: string | null;
  /** The file with the exact positions and values. */
  positions: string[];
  /** The findings behind the line. */
  findings: Finding[];
}

export interface AccessRow {
  id: string;
  name: string;
  note: string;
  label: AccessLabel;
  lines: SourceLine[];
  /** Differences from the state before; `null` if there are none. */
  change: RowChange | null;
}

export interface RowChange {
  more: boolean;
  less: boolean;
  gone: boolean;
  /** The access before, if there was some and the row still has access. */
  was: string;
}

/** Files in which the agents themselves keep what they have seen or the user has confirmed. */
const REMEMBERED = ["claude-code/session", "codex/app-state", "mistral-vibe/local-projects", "mistral-vibe/trusted-folders"];

/** Folders the user has confirmed as trusted; the same file also lists the rejected ones. */
const isTrusted = (source: FindingSource) =>
  source.configKind === "mistral-vibe/trusted-folders" && pointerKeys(source)[0] === "trusted";

export const reason = (finding: Finding, t: T) => t(`reason.${finding.explanation.key.replace(/^finding\./, "")}`);

const lastName = (path: string) => segments(path).at(-1) ?? path;
export const fileName = lastName;

const pointerKeys = (source: FindingSource) =>
  (source.pointer ?? "")
    .split("/")
    .slice(1)
    .map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~"));

/** Name of the project whose settings the source belongs to. */
function projectName(source: FindingSource): string | null {
  const keys = pointerKeys(source);
  if (source.configKind === "claude-code/claude-json") {
    return keys[0] === "projects" && keys[1] ? lastName(keys[1]) : null;
  }
  const folders = segments(source.file ?? "").slice(0, -1);
  if (folders.at(-1)?.startsWith(".")) {
    folders.pop();
  }
  return folders.at(-1) ?? null;
}

/** Who made the entry: the user, a project, the administrator or the agent itself. */
export function origin(finding: Finding, source: FindingSource, t: T): string {
  const agent = finding.agentName;
  if (source.file === null) {
    return t("origin.derived", { agent });
  }
  if (isTrusted(source)) {
    return t("origin.confirmed", { agent });
  }
  if (REMEMBERED.includes(source.configKind) || finding.explanation.key === "finding.knownProject") {
    return t("origin.remembered", { agent });
  }
  if (finding.scope === "managed") {
    return t("origin.admin");
  }
  const project = finding.scope === "project" || finding.scope === "projectLocal" ? projectName(source) : null;
  return project ? t("origin.project", { project }) : t("origin.user", { agent });
}

/** File and readable JSON pointer with its value, e.g. `~/.claude/settings.json: permissions › allow: Read(~/docs/**)`. */
export function position(source: FindingSource, home: string | null, t: T): string {
  if (source.file === null) {
    return "";
  }
  const keys = pointerKeys(source).map((key) => tildify(key, home));
  if (/^\d+$/.test(keys.at(-1) ?? "")) {
    keys.pop();
  }
  const value = source.rawValue === null ? "" : tildify(source.rawValue, home);
  const parts = [tildify(source.file, home), keys.join(" › "), keys.at(-1) === value ? "" : value];
  const text = parts.filter(Boolean).join(": ");
  return source.documentation === "heuristic" ? `${text} (${t("detail.undocumented")})` : text;
}

/** The place a finding is about, seen from the selected one; empty if it is the same. */
function placeFrom(location: Location, finding: Finding): string {
  const { basePath, displayPath, patternKind } = finding.target;
  if (!basePath) {
    return "";
  }
  const here = segments(location.path).length;
  const parts = segments(basePath);
  if (parts.length < here) {
    return parts.at(-1)!;
  }
  if (patternKind === "glob") {
    return segments(displayPath).slice(here).join("/");
  }
  return parts.slice(here).join("/");
}

interface Draft {
  title: string;
  place: string;
  origin: string;
  finding: Finding;
  source: FindingSource;
}

/** One line for everything with the same reason, origin and file; the places are listed in it. */
function merge(drafts: Draft[], home: string | null, t: T): SourceLine[] {
  const groups = new Map<string, Draft[]>();
  for (const draft of drafts) {
    const id = JSON.stringify([draft.title, draft.origin, draft.source.file, draft.place === ""]);
    groups.set(id, [...(groups.get(id) ?? []), draft]);
  }
  return [...groups].map(([id, group]) => {
    const places = [...new Set(group.map((draft) => draft.place).filter(Boolean))];
    return {
      id,
      title: group[0].title,
      detail: [places.length > 0 ? joinNames(places, t) : "", group[0].origin].filter(Boolean).join(" · "),
      file: group[0].source.file,
      positions: [...new Set(group.map((draft) => position(draft.source, home, t)).filter(Boolean))],
      findings: [...new Set(group.map((draft) => draft.finding))],
    };
  });
}

const sourcesOf = (finding: Finding) => [finding.source, ...finding.additionalSources];

/** The agents and MCP servers with access at a place, each with the reasons. */
export function accessRows(location: Location, isComputer: boolean, home: string | null, t: T): AccessRow[] {
  const findingsOf = (access: Access, findings: Finding[]) =>
    findings.filter((finding) => subjectIdOf(finding) === subjectId(access.subject));

  const single = (access: Access): AccessRow => {
    // Protected folders are already named in the line below the agent.
    const findings = findingsOf(access, [...location.findings, ...location.folded]).filter(
      (finding) => finding.explanation.key !== "finding.codex.protectedPath",
    );
    const drafts = findings.flatMap((finding) =>
      sourcesOf(finding).map((source) => ({
        title: isTrusted(source) ? t("reason.trustedFolder") : reason(finding, t),
        place: isComputer ? "" : placeFrom(location, finding),
        origin: origin(finding, source, t),
        finding,
        source,
      })),
    );
    const change = rowChange(access, t);
    return {
      id: subjectId(access.subject),
      name: subjectName(access.subject, t),
      note: change?.gone ? t(location.gone === "missing" ? "history.folderMissing" : "history.gone") : accessNotes(access, t),
      label: accessLabel(access),
      lines: merge(drafts, home, t),
      change,
    };
  };

  /** Many servers or plugins with access to the whole computer share one row. */
  const grouped = (kind: "mcp" | "plugins", all: Access[]): AccessRow[] => {
    const members = all.filter((access) => !access.change?.gone);
    const gone = all.filter((access) => access.change?.gone).map(single);
    if (members.length < 2) {
      return [...members.map(single), ...gone];
    }
    const drafts = members.flatMap((access) =>
      findingsOf(access, location.findings).flatMap((finding) =>
        sourcesOf(finding).map((source) => ({
          title: access.subject.mcpServer ?? access.subject.plugin ?? "",
          place: "",
          origin: startedBy(access.subject, finding, source, t),
          finding,
          source,
        })),
      ),
    );
    const read = members.some((a) => a.read) ? 2 : 0;
    const write = members.some((a) => a.write) ? 2 : 0;
    const more = members.some((a) => a.change?.more);
    const less = members.some((a) => a.change?.less);
    return [
      {
        id: kind,
        name: t(`group.${kind}`, { count: members.length }),
        note: t(`group.${kind}.note`),
        label: accessLabel({ read, write }),
        lines: merge(drafts, home, t),
        change: more || less ? { more, less, gone: false, was: "" } : null,
      },
      ...gone,
    ];
  };

  if (!isComputer) {
    return location.access.map(single);
  }
  const { access } = location;
  return [
    ...access.filter((a) => a.subject.mcpServer === null && a.subject.plugin === null).map(single),
    ...grouped("mcp", access.filter((a) => a.subject.mcpServer !== null)),
    ...grouped("plugins", access.filter((a) => a.subject.plugin !== null)),
  ];
}

function rowChange(access: Access, t: T): RowChange | null {
  const { change } = access;
  if (!change) {
    return null;
  }
  const { more, less, gone, was } = change;
  if (gone || !was) {
    return { more, less, gone, was: "" };
  }
  const label = accessLabel(was);
  const before = label === accessLabel(access) ? accessNotes(was, t) || t("history.noLimits") : t(`access.label.${label}`);
  return { more, less, gone, was: t("history.was", { access: before }) };
}

function startedBy(subject: Subject, finding: Finding, source: FindingSource, t: T): string {
  const agent = t(subject.plugin === null ? "access.startedBy" : "access.ofPlugin", { agent: subject.agentName });
  const inProject = finding.scope === "project" || finding.scope === "projectLocal";
  return inProject ? `${agent} · ${origin(finding, source, t)}` : agent;
}

/** Findings without a place in the tree: the place or rule first, then the reason. */
export function hiddenLines(findings: Finding[], home: string | null, t: T): SourceLine[] {
  const drafts = findings.flatMap((finding) =>
    sourcesOf(finding).map((source) => ({
      title: finding.target.basePath
        ? tildify(finding.target.displayPath, home)
        : finding.target.raw.replace(/^\w+\((.*)\)$/, "$1"),
      place: "",
      origin: `${reason(finding, t)} · ${origin(finding, source, t)}`,
      finding,
      source,
    })),
  );
  return merge(drafts, home, t);
}
