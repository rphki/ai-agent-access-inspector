// Mock of `@tauri-apps/api/core` and `/event` for `pnpm dev:demo` (see vite.config.ts):
// runs the GUI in a browser with a fixture report, e.g. for screenshots.
// Not part of the application build.
import claude from "../../fixtures/claude-code/linux-basic/expected.json";
import codex from "../../fixtures/codex/mcp/expected.json";
import mistralVibe from "../../fixtures/mistral-vibe/not-detected/expected.json";
import { accessView } from "../access";
import { EMPTY_HISTORY, record } from "../history";
import type { History } from "../types/history";
import type { StoredScan } from "../types/report";

const scan = {
  report: {
    formatVersion: "0.1",
    tool: { name: "ai-agent-access-inspector", version: "demo" },
    operatingSystem: "linux",
    results: [claude, codex, mistralVibe],
  },
  finishedAt: Date.UTC(2026, 10, 1, 9, 30),
} as unknown as StoredScan;

/** Three states before the scan: folders come and go, once with a new app version. */
function demoHistory(): History {
  const leaveOut = (...names: string[]) => ({
    ...scan.report,
    results: scan.report.results.map((result) => ({
      ...result,
      findings: result.findings.filter((f) => !names.some((name) => f.target.basePath?.endsWith(name))),
    })),
  });
  const steps = [
    { report: leaveOut("/docs", "/data"), days: 21, version: "demo-old" },
    { report: leaveOut("/data"), days: 14, version: "demo-old" },
    { report: leaveOut("/shared"), days: 7, version: "demo" },
  ];
  return steps.reduce((history, { report, days, version }) => {
    const older = { ...report, tool: { ...report.tool, version } };
    return record(history, accessView(older), older, scan.finishedAt - days * 86_400_000).history;
  }, EMPTY_HISTORY);
}

export async function invoke<T>(command: string): Promise<T> {
  const responses: Record<string, unknown> = {
    get_app_info: { name: "ai-agent-access-inspector", productName: "AI Agent Access Inspector", version: "demo", operatingSystem: "linux" },
    get_scan_details: scan,
    run_scan: scan,
    get_history: demoHistory(),
    export_scan: "/home/alice/ai-agent-access-report-2026-11-01.md",
  };
  return responses[command] as T;
}

/** There is no menu in the browser: the address with `#about` opens the About window. */
export async function listen(event: string, handler: () => void): Promise<() => void> {
  if (window.location.hash === `#${event}`) {
    handler();
  }
  return () => {};
}
