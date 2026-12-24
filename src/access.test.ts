import claudeLinux from "../fixtures/claude-code/linux-basic/expected.json";
import claudeManaged from "../fixtures/claude-code/macos-managed/expected.json";
import claudeRestricted from "../fixtures/claude-code/restricted/expected.json";
import claudeRules from "../fixtures/claude-code/rules/expected.json";
import claudeCredentials from "../fixtures/claude-code/sandbox-credentials/expected.json";
import claudeUntrusted from "../fixtures/claude-code/untrusted/expected.json";
import claudeWindows from "../fixtures/claude-code/windows-basic/expected.json";
import codexLevels from "../fixtures/codex/linux-levels/expected.json";
import codexApp from "../fixtures/codex/macos-app/expected.json";
import codexMcp from "../fixtures/codex/mcp/expected.json";
import codexProfiles from "../fixtures/codex/profiles/expected.json";
import codexRequirements from "../fixtures/codex/requirements/expected.json";
import codexWindows from "../fixtures/codex/windows-basic/expected.json";
import vibeAuto from "../fixtures/mistral-vibe/auto-approve/expected.json";
import vibeLinux from "../fixtures/mistral-vibe/linux-basic/expected.json";
import vibeManaged from "../fixtures/mistral-vibe/macos-managed/expected.json";
import vibeMcp from "../fixtures/mistral-vibe/mcp/expected.json";
import vibeProjects from "../fixtures/mistral-vibe/project-levels/expected.json";
import vibeSandbox from "../fixtures/mistral-vibe/sandbox/expected.json";
import vibeWindows from "../fixtures/mistral-vibe/windows-basic/expected.json";
import { accessView, allNodes, findHome, initiallyOpen, segments, tildify } from "./access";
import type { Access, AccessView, TreeNode } from "./access";
import { reportOf } from "./test/fixtures";
import type { Finding, ScanResult } from "./types/report";

/** Labels of the tree, indented; groups in brackets. */
const outline = (nodes: TreeNode[], depth = 0): string[] =>
  nodes.flatMap((node) => [
    "  ".repeat(depth) + (node.location ? node.label : `[${node.label}]`),
    ...outline(node.children, depth + 1),
  ]);

const at = (view: AccessView, label: string) =>
  allNodes(view.tree).find((node) => node.label === label)!.location!;

const brief = (access: Access[]) =>
  access.map((a) => `${a.subject.mcpServer ?? a.subject.agentId} r${a.read} w${a.write}`);

/** A result with findings derived from a real one, for cases no fixture has. */
function claude(...changes: { path: string; finding: Partial<Finding> }[]): ScanResult {
  const base = claudeLinux as unknown as ScanResult;
  const template = base.findings.find((f) => f.target.raw === "Read(~/docs/**)")!;
  return {
    ...base,
    summary: [],
    findings: changes.map(({ path, finding }, index) => ({
      ...template,
      id: `test-${index}`,
      target: { ...template.target, basePath: path, displayPath: path },
      ...finding,
    })),
  };
}

describe("accessView", () => {
  it("merges the folders of all agents into one tree", () => {
    const view = accessView(reportOf("linux", claudeLinux, codexMcp));
    expect(outline(view.tree)).toEqual(["app", "docs", "Documents", "shared", "/srv/data"]);
    expect(brief(at(view, "app").access)).toEqual(["codex r2 w2", "claude-code r2 w2"]);
    expect(brief(at(view, "Documents").access)).toEqual(["files r2 w2"]);
    expect(at(view, "Documents").attention).toBe(true);
  });

  it("groups folders, compresses paths and leaves out /Users and the home directory", () => {
    const view = accessView(reportOf("macos", codexApp));
    expect(outline(view.tree)).toEqual(["Developer/shop", "[Documents]", "  Codex", "  Notes"]);
    expect(at(view, "Developer/shop").path).toBe("/Users/alice/Developer/shop");
    // The output folder of a chat adds nothing to its parent.
    expect(at(view, "Codex").folded.map((f) => f.target.basePath)).toEqual([
      "/Users/alice/Documents/Codex/2026-11-01/report/outputs",
    ]);
  });

  it("handles Windows paths and drives", () => {
    const view = accessView(reportOf("windows", claudeWindows, codexWindows));
    expect(outline(view.tree)).toEqual(["app", "  src", "Documents", "source\\app", "D:\\data"]);
    // Writing needs a prompt in the project, but not where a rule allows it.
    expect(brief(at(view, "app").access)).toEqual(["claude-code r2 w1"]);
    expect(brief(at(view, "src").access)).toEqual(["claude-code r2 w2"]);
  });

  it("names restrictions at the folder they apply to", () => {
    const view = accessView(reportOf("linux", claudeLinux, codexMcp));
    expect(at(view, "app").access[0].readOnly).toEqual([".git", ".codex"]);
    const levels = accessView(reportOf("linux", codexLevels));
    expect(at(levels, "app").access[0].blocked).toEqual(["**/*.env"]);
  });

  it("keeps access that is not limited to a folder apart", () => {
    const { computer } = accessView(reportOf("linux", claudeLinux, codexMcp));
    expect(brief(computer!.access).slice(0, 2)).toEqual(["codex r2 w0", "claude-code r1 w1"]);
    expect(computer!.attention).toBe(true);
  });

  it("treats Claude Code without a configured mode as auto mode", () => {
    const { computer, tree } = accessView(reportOf("linux", claudeUntrusted));
    expect(brief(computer!.access)).toEqual(["claude-code r2 w2"]);
    expect(brief(tree[0].location!.access)).toEqual(["claude-code r2 w2"]);
  });

  it("names what the sandbox hides from shell commands, but only what exists", () => {
    const view = accessView(reportOf("linux", claudeCredentials));
    expect(brief(view.computer!.access)).toEqual(["claude-code r1 w0"]);
    expect(view.computer!.access[0].blocked.sort()).toEqual(["~/.gnupg", "~/.pgpass", "~/.ssh"]);
    // With a prompt, the listed paths are open to shell commands.
    expect(brief(at(view, "Notes").access)).toEqual(["claude-code r1 w1"]);
    expect(brief(at(view, "Reports").access)).toEqual(["claude-code r0 w1"]);
  });

  it("does not count writing after a prompt if Claude Code refuses to ask", () => {
    const view = accessView(reportOf("macos", claudeRestricted));
    expect(brief(at(view, "app").access)).toEqual(["claude-code r2 w0"]);
    expect(brief(view.computer!.access)).toEqual(["claude-code r2 w0"]);
    expect(view.computer!.access[0].blocked).toEqual(["~/.ssh"]);
  });

  it("shows the fallback if a managed requirement rejects a setting", () => {
    const view = accessView(reportOf("macos", codexRequirements));
    expect(brief(at(view, "work").access)).toEqual(["codex r2 w0"]);
  });

  it("shows no Codex access if the administrator does not allow sessions on the device", () => {
    const off = structuredClone(codexRequirements) as unknown as ScanResult;
    for (const finding of off.findings) {
      const message = { key: "warning.codex.localSessionsOff", args: {}, text: "" };
      finding.warnings.push({ kind: { type: "notEffective", reason: "overriddenByHigherScope" }, severity: "info", message });
    }
    const view = accessView(reportOf("macos", off));
    expect([view.tree, view.computer]).toEqual([[], null]);
    expect(view.hidden.notEffective).toHaveLength(off.findings.length);
  });

  it("puts every finding in exactly one place, except inherited ones", () => {
    const results = [
      claudeLinux, claudeManaged, claudeRules, claudeUntrusted, claudeWindows,
      codexApp, codexLevels, codexMcp, codexProfiles, codexRequirements, codexWindows,
      vibeAuto, vibeLinux, vibeManaged, vibeMcp, vibeProjects, vibeSandbox, vibeWindows,
    ];
    for (const result of results) {
      const report = reportOf("linux", result);
      const view = accessView(report);
      const shown = new Set([
        ...allNodes(view.tree).flatMap((n) => [...(n.location?.findings ?? []), ...(n.location?.folded ?? [])]),
        ...(view.computer?.findings ?? []),
      ]);
      const hidden = Object.values(view.hidden).flat();
      expect(hidden.filter((f) => shown.has(f))).toEqual([]);
      expect(new Set([...shown, ...hidden]).size).toBe(report.results[0].findings.length);
      expect(new Set(hidden).size).toBe(hidden.length);
    }
  });

  it("shows what Mistral Vibe may do in each working folder", () => {
    const view = accessView(reportOf("linux", vibeProjects));
    expect(brief(at(view, "work").access)).toEqual(["mistral-vibe r2 w1"]);
    expect(brief(at(view, "fast").access)).toEqual(["mistral-vibe r2 w2"]);
    // The project's configuration is not loaded in the folder above it.
    expect(at(view, "work").access[0].blocked).toEqual([]);
    const { access } = at(accessView(reportOf("linux", vibeLinux)), "app");
    expect(access[0]).toMatchObject({ blocked: ["secrets"], readOnly: ["generated"] });
  });

  it("does not count what Mistral Vibe's undocumented sandbox blocks", () => {
    const view = accessView(reportOf("linux", vibeSandbox));
    expect(brief(view.computer!.access)).toEqual(["mistral-vibe r2 w1"]);
    expect(view.hidden.restriction).toEqual([]);
  });

  it("shows only the wildcard part of Windows patterns", () => {
    expect(at(accessView(reportOf("windows", vibeWindows)), "D:\\data").access[0].patterns).toEqual(["*"]);
  });

  it("hides rules that are not effective", () => {
    const view = accessView(reportOf("linux", claudeUntrusted));
    expect(outline(view.tree)).toEqual(["repo"]);
    expect(view.hidden.notEffective.map((f) => f.target.raw)).toContain("Read(//**)");
  });

  it("inherits access and respects deny and ask rules", () => {
    const view = accessView(
      reportOf(
        "linux",
        claude(
          { path: "/home/alice/a", finding: { access: "readWrite" } },
          { path: "/home/alice/a/b", finding: { access: "write", effect: "ask" } },
          { path: "/home/alice/a/c", finding: { access: "read" } },
          { path: "/home/alice/a/c", finding: { access: "write", effect: "deny" } },
          { path: "/home/alice/d", finding: { access: "read" } },
          { path: "/home/alice/d", finding: { access: "read", effect: "deny" } },
        ),
      ),
    );
    expect(brief(at(view, "a").access)).toEqual(["claude-code r2 w2"]);
    expect(brief(at(view, "b").access)).toEqual(["claude-code r2 w1"]);
    expect(brief(at(view, "c").access)).toEqual(["claude-code r2 w0"]);
    expect(view.hidden.restriction).toHaveLength(2);
  });

  it("applies a deny rule of a project only to that project", () => {
    const source = { ...(claudeLinux as unknown as ScanResult).findings[0].source, file: "/home/alice/a/.claude/settings.json" };
    const view = accessView(
      reportOf(
        "linux",
        claude(
          { path: "/home/alice/a", finding: {} },
          { path: "/home/alice/b", finding: {} },
          { path: "/home/alice/a/x", finding: { effect: "deny", scope: "project", source } },
          { path: "/home/alice/b", finding: { effect: "deny", scope: "project", source } },
        ),
      ),
    );
    expect(at(view, "a").access[0].blocked).toEqual(["x"]);
    expect(brief(at(view, "b").access)).toEqual(["claude-code r2 w0"]);
  });
});

describe("initiallyOpen", () => {
  it("opens small trees completely and large ones only where something needs attention", () => {
    const small = accessView(reportOf("macos", codexApp)).tree;
    expect(initiallyOpen(small)).toHaveLength(1);
    const many = Array.from({ length: 30 }, (_, i) => ({ path: `/home/alice/${i % 2 ? "x" : "y"}/${i}`, finding: {} }));
    expect(initiallyOpen(accessView(reportOf("linux", claude(...many))).tree)).toEqual([]);
  });
});

describe("paths", () => {
  it("splits Unix, drive and share paths", () => {
    expect(segments("/srv/data")).toEqual(["/", "srv", "data"]);
    expect(segments("C:\\Users\\a")).toEqual(["C:", "Users", "a"]);
    expect(segments("\\\\nas\\share\\x")).toEqual(["\\\\nas\\share", "x"]);
  });

  it("finds and shortens the home directory", () => {
    const home = findHome(reportOf("linux", claudeLinux));
    expect(home).toBe("/home/alice");
    expect(tildify("/home/alice/app", home)).toBe("~/app");
    expect(tildify("/home/alice2/app", home)).toBe("/home/alice2/app");
  });
});
