import { Component, useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { accessView, allNodes, COMPUTER_ID, initiallyOpen } from "./access";
import { api } from "./api";
import { AccessTree } from "./components/AccessTree";
import { errorText } from "./components/errors";
import { LocationDetail } from "./components/LocationDetail";
import { StateBanner } from "./components/StateBanner";
import { CheckedAgents, EmptyState } from "./components/SupportedAgents";
import { Toolbar } from "./components/Toolbar";
import { useI18n } from "./i18n";
import { reportState } from "./report";
import type { StoredScan } from "./types/report";

export default function App() {
  const { t } = useI18n();
  const [scan, setScan] = useState<StoredScan | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Branches the user opened or closed; the others follow `initiallyOpen`. */
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  const runScan = useCallback(() => {
    setRunning(true);
    setError(null);
    api
      .runScan()
      .then(setScan, setError)
      .finally(() => setRunning(false));
  }, []);

  useEffect(() => {
    // Reuse the backend's last scan after a reload; scan on first start.
    api.getScanDetails().then(
      (stored) => (stored ? setScan(stored) : runScan()),
      () => runScan(),
    );
  }, [runScan]);

  const view = useMemo(() => (scan ? accessView(scan.report) : null), [scan]);
  const openAtStart = useMemo(() => new Set(view ? initiallyOpen(view.tree) : []), [view]);
  const isOpen = (id: string) => toggled[id] ?? openAtStart.has(id);

  const folders = view ? allNodes(view.tree).flatMap((node) => node.location ?? []) : [];
  const computer = view?.computer ?? null;
  // Without a (still valid) selection the first folder is shown.
  const selected =
    (selectedId === COMPUTER_ID ? computer : folders.find((folder) => folder.id === selectedId)) ??
    folders[0] ??
    computer;

  return (
    <div className={selected ? "app" : "app app-empty"}>
      {scan && view && selected && (
        <div className="sidebar">
          <AccessTree
            view={view}
            selectedId={selected.id}
            isOpen={isOpen}
            onToggle={(id) => setToggled((previous) => ({ ...previous, [id]: !isOpen(id) }))}
            onSelect={setSelectedId}
          />
          <CheckedAgents results={scan.report.results} />
        </div>
      )}
      <main>
        {scan && view && <Toolbar scan={scan} view={view} running={running} onScan={runScan} />}
        {error !== null && (
          <div role="alert" className="banner banner-error">
            <p>
              {t("state.internalError")} {errorText(error, t)}
            </p>
            <button type="button" onClick={runScan} disabled={running}>
              {t("action.scanAgain")}
            </button>
          </div>
        )}
        {!scan && error === null && <p role="status">{t(running ? "state.running" : "state.loading")}</p>}
        {scan && <StateBanner state={reportState(scan.report)} />}
        {scan && !selected && <EmptyState results={scan.report.results} />}
        {view && selected && (
          <LocationDetail
            key={selected.id}
            location={selected}
            home={view.home}
            onComputer={computer && selected !== computer ? () => setSelectedId(COMPUTER_ID) : null}
          />
        )}
      </main>
    </div>
  );
}

/** Shows the "unexpected internal error" state instead of a blank window. */
export class ErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
