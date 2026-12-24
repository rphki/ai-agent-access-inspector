import claudeLinux from "../fixtures/claude-code/linux-basic/expected.json";
import codexApp from "../fixtures/codex/macos-app/expected.json";
import codexMcp from "../fixtures/codex/mcp/expected.json";
import codexRequirements from "../fixtures/codex/requirements/expected.json";
import vibeProjects from "../fixtures/mistral-vibe/project-levels/expected.json";
import { accessView, allNodes } from "./access";
import type { AccessView } from "./access";
import { CATALOGS, translate } from "./i18n";
import { accessRows, hiddenLines } from "./sources";
import type { AccessRow, SourceLine } from "./sources";
import { reportOf } from "./test/fixtures";

const t = (key: string, args?: Record<string, string | number>) => translate("en", `ui.${key}`, args);

const rowsAt = (view: AccessView, label: string) =>
  accessRows(allNodes(view.tree).find((node) => node.label === label)!.location!, false, view.home, t);
const brief = (lines: SourceLine[]) => lines.map((line) => `${line.title} | ${line.detail} | ${line.file ?? "-"}`);
const named = (rows: AccessRow[], name: string) => rows.find((row) => row.name === name)!;

describe("reasons", () => {
  it("exist for every explanation of the core", () => {
    const missing = Object.keys(CATALOGS.en)
      .filter((key) => key.startsWith("finding."))
      .filter((key) => !(key.replace(/^finding\./, "ui.reason.") in CATALOGS.en));
    expect(missing).toEqual([]);
  });
});

describe("accessRows", () => {
  it("says in a few words why an agent has access and who set it", () => {
    const view = accessView(reportOf("linux", claudeLinux, codexMcp));
    const rows = rowsAt(view, "app");
    expect(brief(named(rows, "Claude Code").lines)).toEqual([
      "Already used as a project | Remembered by Claude Code | /home/alice/.claude.json",
      // A subfolder with the same access has no entry of its own in the tree.
      "Editing without a prompt | src · Settings of the project app | /home/alice/app/.claude/settings.json",
    ]);
    expect(brief(named(rows, "ChatGPT / Codex").lines)).toEqual([
      "Known project | Your settings for ChatGPT / Codex | /home/alice/.codex/config.toml",
    ]);
  });

  it("merges findings with the same reason and file", () => {
    const view = accessView(reportOf("linux", vibeProjects));
    expect(brief(rowsAt(view, "work")[0].lines)).toEqual([
      "Trusted folder | Confirmed by you in Mistral Vibe | /home/alice/.vibe/trusted_folders.toml",
      "Working folder | vendor · Remembered by Mistral Vibe | /home/alice/.vibe/trusted_folders.toml",
    ]);
  });

  it("puts the MCP servers and plugins of the whole computer in one row each", () => {
    const linux = accessView(reportOf("linux", claudeLinux, codexMcp));
    const rows = accessRows(linux.computer!, true, linux.home, t);
    expect(rows.map((row) => row.name)).toEqual(["ChatGPT / Codex", "Claude Code", "5 MCP servers"]);
    const { lines } = rows[2];
    expect(brief(lines)).toContain("files | started by Claude Code | /home/alice/.claude.json");
    expect(brief(lines)).toContain(
      "project_only | started by ChatGPT / Codex · Settings of the project app | /home/alice/app/.codex/config.toml",
    );
    const app = accessView(reportOf("macos", codexApp));
    expect(accessRows(app.computer!, true, app.home, t).map((row) => `${row.name}: ${row.label}`)).toEqual([
      "ChatGPT / Codex: read",
      "MCP server node_repl: readWrite",
      "2 plugins: unclear",
    ]);
  });

  it("gives every row at least one reason", () => {
    for (const result of [claudeLinux, codexApp, codexMcp, codexRequirements, vibeProjects]) {
      const view = accessView(reportOf("linux", result));
      for (const { location } of allNodes(view.tree)) {
        for (const row of location ? accessRows(location, false, view.home, t) : []) {
          expect(row.lines.length, `${location!.path} ${row.name}`).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe("hiddenLines", () => {
  it("starts with the place, followed by the reason", () => {
    const view = accessView(reportOf("linux", claudeLinux));
    expect(brief(hiddenLines(view.hidden.missing, view.home, t))[0]).toBe(
      "/etc/shadow | Reading blocked · Set by the administrator | /etc/claude-code/managed-settings.json",
    );
  });
});
