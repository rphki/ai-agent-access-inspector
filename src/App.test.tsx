import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { accessView } from "./access";
import App from "./App";
import { EMPTY_HISTORY, record } from "./history";
import { I18nProvider } from "./i18n";
import type { Language } from "./i18n";
import { ALL_AGENTS, CODEX_APP, LINUX_BASIC, MALFORMED, NO_CONFIG, NOT_DETECTED } from "./test/fixtures";
import type { History } from "./types/history";
import type { StoredScan } from "./types/report";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));
const invokeMock = vi.mocked(invoke);

/** Mocks the backend: `scan` is returned by `run_scan`; no stored scan exists. */
function backend(scan: StoredScan | Error, overrides: Record<string, unknown> = {}) {
  invokeMock.mockImplementation(async (command: string) => {
    if (command in overrides) {
      const value = overrides[command];
      if (value instanceof Object && "kind" in value) throw value;
      return value;
    }
    switch (command) {
      case "get_app_info":
        return { name: "ai-agent-access-inspector", productName: "App", version: "0.2.0", operatingSystem: "linux" };
      case "get_scan_details":
        return null;
      case "run_scan":
        if (scan instanceof Error) throw { kind: "scanFailed", detail: scan.message };
        return scan;
      default:
        return undefined;
    }
  });
}

function renderApp(language: Language = "en") {
  return render(
    <I18nProvider language={language}>
      <App />
    </I18nProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  invokeMock.mockReset();
});

describe("App", () => {
  it("scans on start and shows the folders of all agents in one tree", async () => {
    backend(LINUX_BASIC);
    renderApp();
    const tree = await screen.findByRole("navigation", { name: "Access" });
    expect(invokeMock).toHaveBeenCalledWith("run_scan");
    const names = within(tree)
      .getAllByRole("button")
      .filter((button) => !button.closest(".history"))
      .map((button) => button.textContent);
    expect(names).toEqual(["Whole computer", "app", "docs", "shared"]);
    // The first folder is selected.
    expect(within(tree).getByRole("button", { name: "app" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("heading", { level: 2, name: "app" })).toBeInTheDocument();
  });

  it("reuses a stored scan instead of scanning again", async () => {
    backend(LINUX_BASIC, { get_scan_details: LINUX_BASIC });
    renderApp();
    await screen.findByRole("navigation");
    expect(invokeMock).not.toHaveBeenCalledWith("run_scan");
  });

  it("shows who has access to the selected folder and why", async () => {
    backend(LINUX_BASIC);
    renderApp();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "shared" }));
    const detail = screen.getByRole("region", { name: "shared" });
    expect(within(detail).getByText("Claude Code")).toBeInTheDocument();
    expect(within(detail).getByText("MCP server files")).toBeInTheDocument();
    expect(within(detail).getByText("started by Claude Code")).toBeInTheDocument();
    expect(within(detail).getAllByText("Read + write")).toHaveLength(2);

    await user.click(within(detail).getByRole("button", { name: "~/shared: Show in file manager" }));
    expect(invokeMock).toHaveBeenCalledWith("open_path_in_file_manager", { path: "/home/alice/shared" });
    // The reasons open in the row of the agent, one row at a time.
    expect(within(detail).queryByText("Additional working folder")).not.toBeInTheDocument();
    const agent = within(detail).getByRole("button", { name: /^Claude Code/ });
    const server = within(detail).getByRole("button", { name: /^MCP server files/ });
    await user.click(server);
    expect(within(detail).getByText("Folder granted at start")).toBeInTheDocument();
    await user.click(agent);
    expect(agent).toHaveAttribute("aria-expanded", "true");
    expect(server).toHaveAttribute("aria-expanded", "false");
    expect(within(detail).getByText("Additional working folder")).toBeInTheDocument();
    expect(within(detail).getByText("Your settings for Claude Code")).toBeInTheDocument();
    const file = within(detail).getByRole("button", { name: /^Open / });
    expect(file).toHaveTextContent("settings.json");
    expect(file).toHaveAttribute("title", "~/.claude/settings.json: permissions › additionalDirectories: ~/shared");
    await user.click(file);
    expect(invokeMock).toHaveBeenCalledWith("open_source_file", { path: "/home/alice/.claude/settings.json" });
    await user.click(agent);
    expect(within(detail).queryByText("Additional working folder")).not.toBeInTheDocument();
  });

  it("shows the access to the whole computer with its warning", async () => {
    backend(LINUX_BASIC);
    renderApp();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "whole computer" }));
    const detail = screen.getByRole("region", { name: "Whole computer" });
    expect(within(detail).getByText("through shell commands · asks first")).toBeInTheDocument();
    expect(within(detail).getByText(/No sandbox is configured/)).toBeInTheDocument();
  });

  describe("history", () => {
    const shared = "/home/alice/shared";
    const [claude] = LINUX_BASIC.report.results;
    /** The scan after `shared` was taken out of the settings. */
    const LESS: StoredScan = {
      finishedAt: LINUX_BASIC.finishedAt + 86_400_000,
      report: {
        ...LINUX_BASIC.report,
        results: [{ ...claude, findings: claude.findings.filter((f) => f.target.basePath !== shared) }],
      },
    };
    const saved = record(EMPTY_HISTORY, accessView(LINUX_BASIC.report), LINUX_BASIC.report, LINUX_BASIC.finishedAt).history;
    const savedStates = () =>
      invokeMock.mock.calls
        .filter(([command]) => command === "save_history")
        .map(([, args]) => (args as { history: History }).history.states.length);

    it("saves a state only when something has changed", async () => {
      backend(LINUX_BASIC);
      renderApp();
      const user = userEvent.setup();
      await screen.findByRole("group", { name: "History" });
      expect(savedStates()).toEqual([1]);
      await user.click(screen.getByRole("button", { name: "Scan again" }));
      expect(savedStates()).toEqual([1]);
      backend(LESS);
      await user.click(screen.getByRole("button", { name: "Scan again" }));
      expect(await screen.findByText("1 less")).toBeInTheDocument();
      expect(savedStates()).toEqual([1, 2]);
    });

    it("shows what is gone and lets the user look at earlier states", async () => {
      backend(LESS, { get_history: saved });
      renderApp();
      const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: /^shared ?Removed$/ }));
      const detail = screen.getByRole("region", { name: "shared" });
      expect(within(detail).getAllByText("no access any more")).toHaveLength(2);
      expect(within(detail).getByText(/^What applies to the/)).toBeInTheDocument();
      expect(within(detail).queryByRole("button", { name: /Show in file manager/ })).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Previous state" }));
      expect(screen.getByText("Earlier state")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "shared" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Previous state" })).toBeDisabled();
      // Only the access of an earlier state is known, not where it came from.
      expect(within(detail).queryByRole("button", { name: /^Claude Code/ })).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "To the current state" }));
      expect(screen.queryByText("Earlier state")).not.toBeInTheDocument();
    });

    it("shows no dots at the next start, only when the state is chosen", async () => {
      const both = record(saved, accessView(LESS.report), LESS.report, LESS.finishedAt).history;
      backend(LESS, { get_history: both });
      renderApp();
      const user = userEvent.setup();
      const time = await screen.findByTitle("All states");
      expect(savedStates()).toEqual([]);
      expect(screen.queryByRole("img", { name: "Removed" })).not.toBeInTheDocument();
      await user.click(time);
      const list = screen.getByRole("list", { name: "All states" });
      expect(within(list).getAllByRole("button")).toHaveLength(2);
      await user.click(within(list).getAllByRole("button")[0]);
      expect(screen.getByRole("button", { name: /^shared ?Removed$/ })).toBeInTheDocument();
    });

    it("does not overwrite a history it cannot read, until the user deletes it", async () => {
      backend(LINUX_BASIC, { get_history: { kind: "historyUnreadable", detail: "history.json" } });
      renderApp();
      const user = userEvent.setup();
      expect(await screen.findByText(/The history cannot be read/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "shared" })).toBeInTheDocument();
      expect(savedStates()).toEqual([]);

      await user.click(screen.getByRole("button", { name: "More" }));
      await user.click(screen.getByRole("button", { name: "Delete history …" }));
      const dialog = screen.getByRole("dialog", { name: "Delete history" });
      expect(invokeMock).not.toHaveBeenCalledWith("clear_history");
      await user.click(within(dialog).getByRole("button", { name: "Delete history" }));
      expect(invokeMock).toHaveBeenCalledWith("clear_history");
      expect(screen.queryByText(/The history cannot be read/)).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Scan again" }));
      expect(savedStates()).toEqual([1]);
    });

    it("says so if the history cannot be written", async () => {
      backend(LINUX_BASIC, { save_history: { kind: "historyNotWritten", detail: "disk full" } });
      renderApp();
      expect(await screen.findByText(/could not be written\. Details: disk full/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "shared" })).toBeInTheDocument();
    });
  });

  it("asks below a warning whether the access is needed and copies a prompt", async () => {
    backend(LINUX_BASIC);
    renderApp();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "whole computer" }));
    const button = screen.getByRole("button", { name: "Do you need this?" });
    expect(screen.queryByText(/^According to your settings/)).not.toBeInTheDocument();
    await user.click(button);
    const prompt = screen.getByText(/^According to your settings/).textContent;
    await user.click(screen.getByRole("button", { name: "Copy prompt" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(prompt);
    await user.click(screen.getByRole("link", { name: "Claude Code documentation" }));
    expect(invokeMock).toHaveBeenCalledWith("open_documentation", { page: "claudePermissions" });
  });

  it("lists what is not in the tree in a dialog", async () => {
    backend(LINUX_BASIC);
    renderApp();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "More" }));
    await user.click(screen.getByRole("button", { name: "Not in the tree (3)" }));
    const dialog = screen.getByRole("dialog", { name: "Not in the tree" });
    expect(within(dialog).getByRole("heading", { name: "Folder no longer exists" })).toBeInTheDocument();
    expect(within(dialog).getByText("/etc/shadow")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows every checked agent, found or not", async () => {
    backend(ALL_AGENTS);
    renderApp();
    const agents = await screen.findByRole("region", { name: "Checked agents" });
    const rows = within(agents)
      .getAllByRole("listitem")
      .map((row) => row.textContent);
    expect(rows).toEqual(["Claude Codefound", "ChatGPT / Codexfound", "Mistral Vibenot found"]);
  });

  it("explains what is checked and what is not", async () => {
    backend(ALL_AGENTS);
    renderApp();
    const user = userEvent.setup();
    const button = await screen.findByRole("button", { name: "What is checked?" });
    await user.click(button);
    const dialog = screen.getByRole("dialog", { name: "What is checked?" });
    // Every agent has a text of its own, not the untranslated key.
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(3);
    expect(within(dialog).queryByText(/scope\./)).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Cursor, VS Code and WebStorm/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(button).toHaveFocus();
  });

  it("shows the About window when it is chosen in the menu", async () => {
    backend(LINUX_BASIC);
    renderApp();
    await screen.findByRole("navigation");
    const [event, handler] = vi.mocked(listen).mock.lastCall!;
    expect(event).toBe("about");
    act(() => handler({ event, id: 1, payload: null }));
    const dialog = screen.getByRole("dialog", { name: "About" });
    expect(await within(dialog).findByText("Version 0.2.0")).toBeInTheDocument();
  });

  it("remembers that the checked agents are collapsed", async () => {
    backend(ALL_AGENTS);
    const user = userEvent.setup();
    const first = renderApp();
    await user.click(await screen.findByRole("button", { name: "Checked agents", expanded: true }));
    first.unmount();
    renderApp();
    const header = await screen.findByRole("button", { name: "AIAA Inspector Info", expanded: false });
    expect(screen.queryByRole("button", { name: "What is checked?" })).not.toBeInTheDocument();
    await user.click(header);
    expect(screen.getByRole("button", { name: "What is checked?" })).toBeInTheDocument();
  });

  it("opens the About window below the checked agents", async () => {
    backend(ALL_AGENTS);
    renderApp();
    await userEvent.setup().click(await screen.findByRole("button", { name: "About AIAA Inspector" }));
    expect(screen.getByRole("dialog", { name: "About" })).toBeInTheDocument();
  });

  it("says that it gives no guarantee and leads to the isolation guide", async () => {
    backend(ALL_AGENTS);
    renderApp();
    const user = userEvent.setup();
    const button = await screen.findByRole("button", { name: "What is checked?" });
    await user.click(button);
    expect(screen.getByRole("heading", { name: "An overview, not a guarantee" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "How to isolate an agent" }));
    const dialog = screen.getByRole("dialog", { name: "How reliable are the permissions?" });
    expect(within(dialog).getByRole("tab", { name: "Isolate" })).toHaveAttribute("aria-selected", "true");
    expect(within(dialog).getByText("sbx login")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(button).toHaveFocus();
  });

  it("explains every agent and opens its documentation by name, not by address", async () => {
    backend(ALL_AGENTS, { open_documentation: { kind: "linkFailed", detail: "no browser" } });
    renderApp();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "How reliable are the permissions?" }));
    const dialog = screen.getByRole("dialog");
    const tabs = within(dialog).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Basics", "Claude Code", "Codex", "Mistral Vibe", "Isolate"]);
    for (const tab of tabs) {
      await user.click(tab);
      // No untranslated key.
      expect(within(dialog).queryByText(/ui\.|rights\./)).not.toBeInTheDocument();
    }
    await user.click(tabs[0]);
    await user.keyboard("{ArrowRight}");
    expect(tabs[1]).toHaveFocus();
    await user.click(within(dialog).getByRole("link", { name: "Permissions" }));
    expect(invokeMock).toHaveBeenCalledWith("open_documentation", { page: "claudePermissions" });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("could not be opened in the browser");
  });

  it("opens and closes branches", async () => {
    backend(CODEX_APP);
    renderApp();
    const user = userEvent.setup();
    expect(await screen.findByRole("button", { name: "Notes" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Collapse Documents" }));
    expect(screen.queryByRole("button", { name: "Notes" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Expand Documents" }));
    expect(screen.getByRole("button", { name: "Notes" })).toBeInTheDocument();
  });

  it("explains a refused open action", async () => {
    backend(LINUX_BASIC, { open_path_in_file_manager: { kind: "pathNotInReport", detail: "/home/alice/app" } });
    renderApp();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "~/app: Show in file manager" }));
    expect(await screen.findByText(/not part of the last scan/)).toBeInTheDocument();
  });

  it("shows the empty states", async () => {
    backend(NOT_DETECTED);
    const { unmount } = renderApp();
    const empty = await screen.findByRole("region", { name: "No supported agent found" });
    expect(within(empty).getByText("Claude Code")).toBeInTheDocument();
    expect(within(empty).getByText("~/.claude")).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    unmount();

    backend(NO_CONFIG);
    renderApp();
    expect(await screen.findByText(/Claude Code was found, but its configuration grants no relevant access/)).toBeInTheDocument();
  });

  it("shows a partially failed scan with its diagnostics", async () => {
    backend(MALFORMED);
    renderApp();
    expect(await screen.findByText(/only partially successful/)).toBeInTheDocument();
    expect(screen.getByText("1 configuration file(s) could not be read.")).toBeInTheDocument();
    expect(screen.getByText(/configuration file\(s\) contain invalid values/)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "More" }));
    await user.click(screen.getByRole("button", { name: /^Diagnostics/ }));
    expect(screen.getByText(/The file is not valid JSON/)).toBeVisible();
  });

  it("shows an internal error and allows a new scan", async () => {
    backend(new Error("thread panicked"));
    renderApp();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The scan failed unexpectedly. Details: thread panicked");
    backend(LINUX_BASIC);
    await userEvent.setup().click(within(alert).getByRole("button", { name: "Scan again" }));
    expect(await screen.findByRole("navigation")).toBeInTheDocument();
  });

  it("switches the language", async () => {
    backend(LINUX_BASIC);
    renderApp("de");
    expect(await screen.findByRole("button", { name: /^Ganzer Computer/ })).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /^Claude Code/ }));
    expect(screen.getByText("Hier benutzt")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mehr" }));
    await user.selectOptions(screen.getByLabelText("Sprache"), "en");
    expect(screen.getByText("Used here")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
  });

  it("exports with the chosen format and path privacy", async () => {
    backend(LINUX_BASIC, { export_scan: "/home/alice/report.json" });
    renderApp();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "More" }));
    await user.click(screen.getByRole("button", { name: "Export …" }));
    const dialog = screen.getByRole("dialog", { name: "Export report" });
    await user.click(within(dialog).getByLabelText(/^JSON/));
    await user.click(within(dialog).getByLabelText("Home directory as ~ and anonymised user names"));
    await user.click(within(dialog).getByRole("button", { name: "Save …" }));
    expect(invokeMock).toHaveBeenCalledWith("export_scan", {
      format: "json",
      privacy: "anonymized",
      translations: null,
    });
    expect(await within(dialog).findByText("Saved to /home/alice/report.json.")).toBeInTheDocument();
  });

  it("exports Markdown in the GUI language", async () => {
    backend(LINUX_BASIC, { export_scan: null });
    renderApp("de");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Mehr" }));
    await user.click(screen.getByRole("button", { name: "Exportieren …" }));
    const dialog = screen.getByRole("dialog", { name: "Bericht exportieren" });
    await user.click(within(dialog).getByRole("button", { name: "Speichern …" }));
    const call = invokeMock.mock.calls.find(([command]) => command === "export_scan")!;
    const args = call[1] as { format: string; privacy: string; translations: Record<string, string> };
    expect(args.format).toBe("markdown");
    expect(args.privacy).toBe("full");
    expect(args.translations["finding.knownProject"]).toMatch(/^Hier benutzt/);
    expect(await within(dialog).findByText("Export abgebrochen.")).toBeInTheDocument();
  });

  it("shows a failed export", async () => {
    backend(LINUX_BASIC, { export_scan: { kind: "exportFailed", detail: "/readonly/report.md: denied" } });
    renderApp();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "More" }));
    await user.click(screen.getByRole("button", { name: "Export …" }));
    const dialog = screen.getByRole("dialog", { name: "Export report" });
    await user.click(within(dialog).getByRole("button", { name: "Save …" }));
    expect(
      await within(dialog).findByText("The export could not be written. Details: /readonly/report.md: denied"),
    ).toBeInTheDocument();
  });
});
