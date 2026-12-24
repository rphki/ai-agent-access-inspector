import claudeLinux from "../fixtures/claude-code/linux-basic/expected.json";
import codexApp from "../fixtures/codex/macos-app/expected.json";
import { accessView, allNodes, COMPUTER_ID } from "./access";
import type { Access, Level } from "./access";
import { compare, countChanges, EMPTY_HISTORY, MAX_STATES, record, stateView } from "./history";
import { reportOf } from "./test/fixtures";
import type { History, HistoryPlace, HistoryState } from "./types/history";
import type { Diagnostic, ScanReport, ScanResult } from "./types/report";

const rights = (read: Level, write: Level, more: Partial<Access> = {}, agentId = "claude-code"): Access => ({
  subject: { agentId, agentName: agentId, mcpServer: null, plugin: null },
  read,
  write,
  inheritedFrom: null,
  shell: false,
  patterns: [],
  onlyPatterns: false,
  readOnly: [],
  blocked: [],
  ...more,
});

const state = (places: Record<string, Access[]>): HistoryState => ({
  savedAt: 0,
  operatingSystem: "linux",
  afterUpdate: null,
  places: Object.entries(places).map(
    ([path, access]): HistoryPlace => ({ path: path === "*" ? null : path, isFile: false, access }),
  ),
  missing: [],
  broken: {},
});

/** Changes as `path agent +-`, for places with a difference. */
const changes = (before: HistoryState, after: HistoryState) =>
  compare(before, after).flatMap(({ place, access }) =>
    access.flatMap((a) =>
      a.change
        ? `${place.path ?? "*"} ${a.subject.agentId} ${a.change.more ? "+" : ""}${a.change.less ? "-" : ""}${a.change.gone ? " gone" : ""}`
        : [],
    ),
  );

describe("compare", () => {
  it("marks more and less access", () => {
    const before = state({ "*": [rights(1, 1)], "/a": [rights(2, 0)], "/b": [rights(2, 2)], "/c": [rights(2, 1)] });
    const after = state({ "*": [rights(2, 0)], "/a": [rights(2, 1)], "/c": [rights(2, 1)], "/d": [rights(2, 0)] });
    expect(changes(before, after)).toEqual([
      "* claude-code +-",
      "/a claude-code +",
      "/d claude-code +",
      "/b claude-code - gone",
    ]);
    expect(countChanges(before, after)).toEqual({ more: 3, less: 2 });
    expect(changes(before, before)).toEqual([]);
  });

  it("marks only the agent that lost its access", () => {
    const before = state({ "/a": [rights(2, 2), rights(2, 2, {}, "codex")] });
    const after = state({ "/a": [rights(2, 2, {}, "codex")] });
    const [place] = compare(before, after);
    expect(changes(before, after)).toEqual(["/a claude-code - gone"]);
    expect(place.gone).toBe(false);
  });

  it("does not take a folder that gets or loses its own entry for a change", () => {
    const folded = state({ "/a": [rights(2, 1)] });
    const own = state({ "/a": [rights(2, 1)], "/a/b": [rights(2, 1)] });
    expect(changes(folded, own)).toEqual([]);
    expect(changes(own, folded)).toEqual([]);
    // Another agent joins below; the first one had access all along.
    const joined = state({ "/a": [rights(2, 1)], "/a/b": [rights(2, 1), rights(2, 2, {}, "codex")] });
    expect(changes(folded, joined)).toEqual(["/a/b codex +"]);
    // Below, writing was allowed; now only the rule above is left.
    const wider = state({ "/a": [rights(2, 1)], "/a/b": [rights(2, 2)] });
    expect(changes(wider, folded)).toEqual(["/a/b claude-code -"]);
  });

  it("does not pass on access that a rule or a pattern excludes", () => {
    const own = state({ "/a": [rights(2, 2)], "/a/b": [rights(2, 2)] });
    expect(changes(state({ "/a": [rights(2, 2, { blocked: ["b"] })] }), own)).toEqual(["/a/b claude-code +"]);
    expect(changes(state({ "/a": [rights(2, 2, { readOnly: ["b"] })] }), own)).toEqual(["/a/b claude-code +"]);
    const pattern = rights(2, 0, { patterns: ["*.md"], onlyPatterns: true });
    expect(changes(state({ "/a": [pattern] }), state({ "/a": [pattern], "/a/b": [rights(2, 0)] }))).toEqual([
      "/a/b claude-code +",
    ]);
  });

  it("notices exceptions, but not the folders Codex protects by itself", () => {
    const plain = state({ "/a": [rights(2, 2)] });
    const limited = state({ "/a": [rights(2, 2, { blocked: ["secrets"] })] });
    expect(changes(plain, limited)).toEqual(["/a claude-code -"]);
    expect(changes(limited, plain)).toEqual(["/a claude-code +"]);
    expect(changes(plain, state({ "/a": [rights(2, 2, { readOnly: [".git"] })] }))).toEqual([]);
  });

  it("compares paths like the system does", () => {
    const upper = { ...state({ "C:\\Work": [rights(2, 2)] }), operatingSystem: "windows" as const };
    const lower = { ...state({ "c:\\work": [rights(2, 2)] }), operatingSystem: "windows" as const };
    expect(changes(upper, lower)).toEqual([]);
    expect(changes(state({ "/A": [rights(2, 2)] }), state({ "/a": [rights(2, 2)] }))).toHaveLength(2);
  });
});

const CLAUDE = claudeLinux as unknown as ScanResult;
const CODEX = codexApp as unknown as ScanResult;

const report = (...results: ScanResult[]): ScanReport => reportOf("linux", ...results);
const scan = (history: History, scanned: ScanReport, now = 1) => record(history, accessView(scanned), scanned, now);

/** Without the findings about a folder, as if its entry had been removed. */
const without = (result: ScanResult, path: string): ScanResult => ({
  ...result,
  findings: result.findings.filter((f) => f.target.basePath !== path),
});

/** The settings file cannot be parsed: a diagnostic and no findings. */
const broken = (result: ScanResult): ScanResult => ({
  ...result,
  findings: [],
  diagnostics: [
    { level: "error", code: "invalidJson", file: "/home/alice/.claude/settings.json", pointer: null } as unknown as Diagnostic,
  ],
});

const SHARED = "/home/alice/shared";

describe("record", () => {
  it("adds a state only if something has changed", () => {
    const first = scan(EMPTY_HISTORY, report(CLAUDE));
    expect(first).toMatchObject({ added: true, save: true });
    expect(first.history.states).toHaveLength(1);

    const same = scan(first.history, report(CLAUDE), 2);
    expect(same).toMatchObject({ added: false, save: false });
    expect(same.history).toBe(first.history);

    const less = scan(first.history, report(without(CLAUDE, SHARED)), 3);
    expect(less.added).toBe(true);
    expect(less.history.states.map((s) => s.savedAt)).toEqual([1, 3]);
    expect(countChanges(less.history.states[0], less.history.states[1])).toEqual({ more: 0, less: 1 });
  });

  it("keeps no findings, values or messages", () => {
    const { history } = scan(EMPTY_HISTORY, report(CLAUDE, CODEX));
    const text = JSON.stringify(history);
    for (const word of ["findings", "rawValue", "excerpt", "pointer", "settings.json", "explanation"]) {
      expect(text).not.toContain(word);
    }
  });

  it("drops the oldest states", () => {
    let { history } = scan(EMPTY_HISTORY, report(CLAUDE), 0);
    for (let i = 1; i <= MAX_STATES; i += 1) {
      history = scan(history, report(i % 2 ? without(CLAUDE, SHARED) : CLAUDE), i).history;
    }
    expect(history.states).toHaveLength(MAX_STATES);
    expect(history.states[0].savedAt).toBe(1);
  });

  it("marks differences after an app update, once", () => {
    const { history } = scan(EMPTY_HISTORY, report(CLAUDE));
    const newer = (result: ScanResult): ScanReport => {
      const next = report(result);
      return { ...next, tool: { ...next.tool, version: "9.0.0" } };
    };
    const updated = scan(history, newer(without(CLAUDE, SHARED)));
    expect(updated.history.states[1].afterUpdate).toBe("9.0.0");

    // An update without differences is remembered and not blamed later.
    const quiet = scan(history, newer(CLAUDE));
    expect(quiet).toMatchObject({ added: false, save: true });
    expect(scan(quiet.history, newer(without(CLAUDE, SHARED))).history.states[1].afterUpdate).toBeNull();
  });

  it("keeps the last valid access of an agent whose file is broken", () => {
    const { history } = scan(EMPTY_HISTORY, report(CLAUDE, CODEX));
    const invalid = scan(history, report(broken(CLAUDE), CODEX));
    expect(invalid).toMatchObject({ added: false, save: false });
    expect(invalid.unreadable).toEqual([
      { agentName: "Claude Code", files: ["/home/alice/.claude/settings.json"] },
    ]);
    const live = stateView(invalid.current, null, accessView(report(broken(CLAUDE), CODEX)), "/home/alice");
    expect(allNodes(live.tree).some((node) => node.location?.path === SHARED)).toBe(true);

    // A change of another agent is still saved, and the notice stays.
    const other = scan(invalid.history, report(broken(CLAUDE), { ...CODEX, findings: [] }));
    expect(other.added).toBe(true);
    expect(compare(other.history.states[0], other.current).flatMap((c) => c.access.filter((a) => a.change)))
      .toSatisfy((changed: Access[]) => changed.length > 0 && changed.every((a) => a.subject.agentId === "codex"));
    expect(other.unreadable).toHaveLength(1);

    // Valid again and unchanged: nothing to report.
    const valid = scan(other.history, report(CLAUDE, { ...CODEX, findings: [] }));
    expect(valid).toMatchObject({ added: false, unreadable: [] });
  });

  it("tells a deleted folder from removed access", () => {
    const { history } = scan(EMPTY_HISTORY, report(CLAUDE));
    const deleted: ScanResult = {
      ...CLAUDE,
      findings: CLAUDE.findings.map((f) =>
        f.target.basePath === SHARED ? { ...f, pathState: { ...f.pathState, existence: "missing" } } : f,
      ),
    };
    expect(scan(history, report(deleted)).current.missing).toEqual([SHARED]);
    expect(scan(history, report(without(CLAUDE, SHARED))).current.missing).toEqual([]);
  });
});

describe("stateView", () => {
  it("shows the same tree as the scan if nothing is compared", () => {
    for (const result of [CLAUDE, CODEX]) {
      const scanned = report(result);
      const view = accessView(scanned);
      const { current } = scan(EMPTY_HISTORY, scanned);
      expect(stateView(current, null, view, view.home)).toEqual({ tree: view.tree, computer: view.computer });
    }
  });

  it("keeps what is gone as a ghost", () => {
    const { history } = scan(EMPTY_HISTORY, report(CLAUDE));
    const { current } = scan(history, report(without(CLAUDE, SHARED)));
    const { tree, computer } = stateView(current, history.states[0], null, "/home/alice");
    const ghost = allNodes(tree).find((node) => node.location?.path === SHARED)!.location!;
    expect(ghost.gone).toBe("removed");
    expect(ghost.access.every((a) => a.change?.gone)).toBe(true);
    expect(computer?.id).toBe(COMPUTER_ID);
    expect(computer?.gone).toBeUndefined();
  });
});
