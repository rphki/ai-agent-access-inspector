// The history of access states (SPEC.md, History): what is remembered of a
// scan, when a new state is saved and what differs between two states.
// Compared is the computed access per place, never the findings. No UI code.
import { allNodes, bySubjectName, COMPUTER_ID, locationKey, segments, startsWith, subjectId, treeOf } from "./access";
import type { Access, AccessView, Location, TreeNode } from "./access";
import type { History, HistoryPlace, HistoryState } from "./types/history";
import type { ScanReport } from "./types/report";

export const HISTORY_VERSION = 1;
/** Older states are dropped. The backend enforces the same limit. */
export const MAX_STATES = 100;

export const EMPTY_HISTORY: History = { formatVersion: HISTORY_VERSION, appVersion: "", states: [] };

/** Files that could not be evaluated at all, so that access seems to be missing. */
const BROKEN_CODES = ["invalidJson", "invalidToml", "unreadableFile", "fileTooLarge", "notARegularFile", "internal"];

/** Codex protects these as soon as they exist, e.g. after `git init`; that is not a change of rights. */
const PROTECTED = [".git", ".agents", ".codex", ".aws"];

// --- Comparing -----------------------------------------------------------------

interface Indexed {
  state: HistoryState;
  places: { key: string[]; place: HistoryPlace }[];
  byId: Map<string, HistoryPlace>;
}

const idOf = (place: HistoryPlace, state: HistoryState) =>
  place.path === null ? COMPUTER_ID : locationKey(place.path, state.operatingSystem).join("\0");

function index(state: HistoryState): Indexed {
  return {
    state,
    places: state.places.flatMap((place) =>
      place.path === null ? [] : [{ key: locationKey(place.path, state.operatingSystem), place }],
    ),
    byId: new Map(state.places.map((place) => [idOf(place, state), place])),
  };
}

const isBelow = (rest: string[], names: string[], state: HistoryState) =>
  names.some((name) => {
    const parts = name.split("/").map((part) => (state.operatingSystem === "linux" ? part : part.toLowerCase()));
    return startsWith(rest, parts);
  });

/** Access of a subject at a place, also if it only comes from a folder above it. */
function effective(at: Indexed, id: string, key: string[], subject: string): Access | null {
  const find = (place: HistoryPlace) => place.access.find((a) => subjectId(a.subject) === subject) ?? null;
  const own = at.byId.get(id);
  if (own || id === COMPUTER_ID) {
    return own ? find(own) : null;
  }
  let above: { key: string[]; place: HistoryPlace } | null = null;
  for (const candidate of at.places) {
    if (startsWith(key, candidate.key) && (above === null || candidate.key.length > above.key.length)) {
      above = candidate;
    }
  }
  const access = above && find(above.place);
  if (!above || !access || access.onlyPatterns) {
    return null;
  }
  const rest = key.slice(above.key.length);
  if (isBelow(rest, access.blocked, at.state)) {
    return null;
  }
  return {
    ...access,
    write: isBelow(rest, access.readOnly, at.state) ? 0 : access.write,
    inheritedFrom: access.inheritedFrom ?? segments(above.place.path!).at(-1)!,
    patterns: [],
    readOnly: [],
    blocked: [],
  };
}

/** Exceptions that were added or removed at a place; those with a place of their own are shown there. */
function exceptions(from: string[], to: string[], key: string[], os: HistoryState["operatingSystem"], known: (id: string) => boolean) {
  return to.some((name) => {
    if (from.includes(name) || PROTECTED.includes(name)) {
      return false;
    }
    const rest = name.split("/").map((part) => (os === "linux" ? part : part.toLowerCase()));
    return !known([...key, ...rest].join("\0"));
  });
}

export interface PlaceChange {
  id: string;
  /** From the newer state, or from the older one if the place is gone. */
  place: HistoryPlace;
  access: Access[];
  gone: boolean;
}

/** All places of both states with their access; what differs has a `change`. */
export function compare(before: HistoryState, after: HistoryState): PlaceChange[] {
  const old = index(before);
  const now = index(after);
  const os = after.operatingSystem;
  const known = (id: string) => old.byId.has(id) || now.byId.has(id);
  return [...new Set([...now.byId.keys(), ...old.byId.keys()])].flatMap((id): PlaceChange[] => {
    const place = now.byId.get(id) ?? old.byId.get(id)!;
    const key = place.path === null ? [] : locationKey(place.path, os);
    const subjects = new Set([...(now.byId.get(id)?.access ?? []), ...(old.byId.get(id)?.access ?? [])].map((a) => subjectId(a.subject)));
    const access = [...subjects].flatMap((subject): Access[] => {
      const was = effective(old, id, key, subject);
      const is = effective(now, id, key, subject);
      if (!was || !is) {
        const change = { more: is !== null, less: was !== null, was, gone: is === null };
        return is || was ? [{ ...(is ?? was)!, change }] : [];
      }
      let more = is.read > was.read || is.write > was.write || (was.onlyPatterns && !is.onlyPatterns);
      let less = is.read < was.read || is.write < was.write || (!was.onlyPatterns && is.onlyPatterns);
      if (old.byId.has(id) && now.byId.has(id)) {
        const differs = (from: string[], to: string[]) => exceptions(from, to, key, os, known);
        const limits = (a: Access) => [...a.blocked, ...a.readOnly];
        more ||= differs(was.patterns, is.patterns) || differs(limits(is), limits(was));
        less ||= differs(is.patterns, was.patterns) || differs(limits(was), limits(is));
      }
      return [more || less ? { ...is, change: { more, less, was, gone: false } } : is];
    });
    // A place without an entry of its own any more is only of interest if access was lost there.
    if (!now.byId.has(id) && !access.some((a) => a.change?.less)) {
      return [];
    }
    return [{ id, place, access: access.sort(bySubjectName), gone: access.length > 0 && access.every((a) => a.change?.gone) }];
  });
}

export interface ChangeCount {
  more: number;
  less: number;
}

/** Number of places with more and with less access than in the state before. */
export function countChanges(before: HistoryState, after: HistoryState): ChangeCount {
  const changes = compare(before, after);
  return {
    more: changes.filter((c) => c.access.some((a) => a.change?.more)).length,
    less: changes.filter((c) => c.access.some((a) => a.change?.less)).length,
  };
}

const differ = (before: HistoryState, after: HistoryState) => compare(before, after).some((c) => c.access.some((a) => a.change));

// --- Recording -----------------------------------------------------------------

function places(view: AccessView): HistoryPlace[] {
  const folders = allNodes(view.tree).flatMap((node) => node.location ?? []);
  return [
    ...(view.computer ? [{ path: null, isFile: false, access: view.computer.access }] : []),
    ...folders.map(({ path, isFile, access }) => ({ path, isFile, access })),
  ];
}

function brokenFiles(report: ScanReport): Record<string, string[]> {
  const broken: Record<string, string[]> = {};
  for (const { scanner, diagnostics } of report.results) {
    const files = diagnostics.filter((d) => BROKEN_CODES.includes(d.code)).map((d) => d.file ?? d.code);
    if (files.length > 0) broken[scanner.id] = [...new Set(files)].sort();
  }
  return broken;
}

/** Replaces the access of `agents` by what `last` says about them. */
function keepAgents(current: HistoryPlace[], last: HistoryState, agents: string[]): HistoryPlace[] {
  const id = (place: HistoryPlace) => idOf(place, last);
  const kept = (place: HistoryPlace) => place.access.filter((a) => agents.includes(a.subject.agentId));
  const result = new Map(
    current.map((place) => [id(place), { ...place, access: place.access.filter((a) => !agents.includes(a.subject.agentId)) }]),
  );
  for (const place of last.places) {
    const own = result.get(id(place));
    result.set(id(place), { ...(own ?? place), access: [...(own?.access ?? []), ...kept(place)].sort(bySubjectName) });
  }
  return [...result.values()].filter((place) => place.access.length > 0);
}

export interface UnreadableAgent {
  agentName: string;
  files: string[];
}

export interface Recorded {
  history: History;
  /** What the scan found, with the last valid access of agents in `unreadable`. */
  current: HistoryState;
  /** A state was added. */
  added: boolean;
  /** The history has to be written. */
  save: boolean;
  /** Agents whose configuration can no longer be read since the last state. */
  unreadable: UnreadableAgent[];
}

/** Adds the scan to the history if it differs from the last state. */
export function record(history: History, view: AccessView, report: ScanReport, now: number): Recorded {
  const last = history.states.at(-1);
  const appVersion = report.tool.version;
  const broken = brokenFiles(report);
  const current: HistoryState = {
    savedAt: now,
    operatingSystem: report.operatingSystem,
    afterUpdate: null,
    places: places(view),
    missing: [],
    broken,
  };
  const append = (state: HistoryState): History => ({
    formatVersion: HISTORY_VERSION,
    appVersion,
    states: [...history.states, state].slice(-MAX_STATES),
  });
  if (!last) {
    return { history: append(current), current, added: true, save: true, unreadable: [] };
  }

  const newlyBroken = report.results.filter(({ scanner }) =>
    broken[scanner.id]?.some((file) => !last.broken[scanner.id]?.includes(file)),
  );
  const agents = newlyBroken.map(({ scanner }) => scanner.id);
  if (agents.length > 0) {
    current.places = keepAgents(current.places, last, agents);
    // Stays as it was, so that the file counts as newly broken until it is valid again.
    current.broken = { ...broken };
    for (const agent of agents) {
      if (last.broken[agent]) current.broken[agent] = last.broken[agent];
      else delete current.broken[agent];
    }
  }
  const missing = new Set(view.hidden.missing.flatMap((f) => f.target.basePath ?? []).map((p) => locationKey(p, report.operatingSystem).join("\0")));
  current.missing = compare(last, current).filter((c) => c.gone && missing.has(c.id)).map((c) => c.place.path!);

  const unreadable = newlyBroken.map(({ scanner }) => ({ agentName: scanner.name, files: broken[scanner.id] }));
  if (differ(last, current)) {
    current.afterUpdate = history.appVersion === appVersion ? null : appVersion;
    return { history: append(current), current, added: true, save: true, unreadable };
  }
  // The next difference must not be blamed on an update that changed nothing.
  const sameFiles = JSON.stringify(last.broken) === JSON.stringify(current.broken);
  if (history.appVersion === appVersion && sameFiles) {
    return { history, current, added: false, save: false, unreadable };
  }
  const states = [...history.states.slice(0, -1), { ...last, broken: current.broken }];
  return { history: { ...history, appVersion, states }, current, added: false, save: true, unreadable };
}

// --- Showing -------------------------------------------------------------------

export interface StateView {
  tree: TreeNode[];
  computer: Location | null;
}

/**
 * Tree and details for a state. `before` is the state to compare it with, or
 * `null` to show no changes. `live` adds the findings of the current scan.
 */
export function stateView(state: HistoryState, before: HistoryState | null, live: AccessView | null, home: string | null): StateView {
  const known = new Map<string, Location>();
  if (live) {
    allNodes(live.tree).forEach((node) => node.location && known.set(node.location.id, node.location));
    if (live.computer) known.set(COMPUTER_ID, live.computer);
  }
  const shown: PlaceChange[] = before
    ? compare(before, state)
    : state.places.map((place) => ({ id: idOf(place, state), place, access: place.access, gone: false }));
  const locations = shown.map(({ id, place, access, gone }): Location => {
    const current = known.get(id);
    const location: Location = {
      id,
      path: place.path ?? "",
      isFile: place.isFile,
      findings: current?.findings ?? [],
      folded: current?.folded ?? [],
      attention: current?.attention ?? false,
      access,
    };
    return gone ? { ...location, gone: state.missing.includes(place.path ?? "") ? "missing" : "removed" } : location;
  });
  return {
    tree: treeOf(locations.filter(({ id }) => id !== COMPUTER_ID), state.operatingSystem, home),
    computer: locations.find(({ id }) => id === COMPUTER_ID) ?? null,
  };
}
