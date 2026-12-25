import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { About } from "./About";
import { accessView, allNodes, COMPUTER_ID, initiallyOpen } from "./access";
import { api } from "./api";
import { AccessTree } from "./components/AccessTree";
import { errorText } from "./components/errors";
import { HistoryBar } from "./components/HistoryBar";
import { HistoryNotices } from "./components/HistoryNotices";
import { LocationDetail } from "./components/LocationDetail";
import { StateBanner } from "./components/StateBanner";
import { CheckedAgents, EmptyState } from "./components/SupportedAgents";
import { Toolbar } from "./components/Toolbar";
import { EMPTY_HISTORY, record, stateView } from "./history";
import type { Recorded } from "./history";
import { useI18n } from "./i18n";
import { reportState } from "./report";
import type { History } from "./types/history";
import type { StoredScan } from "./types/report";

export default function App() {
  const { t, language } = useI18n();
  const [scan, setScan] = useState<StoredScan | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<unknown>(null);
  /** The last scan in the history; `null` if the history cannot be used. */
  const [recorded, setRecorded] = useState<Recorded | null>(null);
  const [historyError, setHistoryError] = useState<unknown>(null);
  /** The current state was added since the start, so its differences are news. */
  const [isNews, setIsNews] = useState(false);
  /** Index of the state chosen in the history; `null` for the current scan. */
  const [chosen, setChosen] = useState<number | null>(null);
  const history = useRef<Promise<History> | null>(null);
  /** Writes one after the other, so that an older history never replaces a newer one. */
  const writing = useRef<Promise<void>>(Promise.resolve());
  const unsaved = useRef(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Branches the user opened or closed; the others follow `initiallyOpen`. */
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  const [showAbout, setShowAbout] = useState(false);
  /** Gets the focus back when the About window closes; `null` if the menu opened it. */
  const aboutOpener = useRef<HTMLElement | null>(null);

  const write = useCallback((action: () => Promise<void>) => {
    const done = writing.current.then(action);
    writing.current = done.catch(() => {});
    return done;
  }, []);

  /** Shows a scan and adds it to the history if something has changed. */
  const show = useCallback(
    async (next: StoredScan) => {
      history.current ??= api.getHistory().then((saved) => saved ?? EMPTY_HISTORY);
      let result: Recorded | null = null;
      try {
        let latest: Promise<History>;
        let saved: History;
        do {
          // Another scan may have been added while waiting.
          latest = history.current;
          saved = await latest;
        } while (latest !== history.current);
        result = record(saved, accessView(next.report), next.report, next.finishedAt);
        history.current = Promise.resolve(result.history);
      } catch (reason) {
        setHistoryError(reason);
      }
      setScan(next);
      setRecorded(result);
      setChosen(null);
      if (!result) {
        return;
      }
      const { history: updated } = result;
      if (result.added) setIsNews(true);
      unsaved.current ||= result.save;
      if (unsaved.current) {
        write(() => api.saveHistory(updated)).then(() => {
          unsaved.current = false;
          setHistoryError(null);
        }, setHistoryError);
      }
    },
    [write],
  );

  const clearHistory = async () => {
    await write(api.clearHistory);
    history.current = Promise.resolve(EMPTY_HISTORY);
    unsaved.current = false;
    setRecorded(null);
    setHistoryError(null);
    setIsNews(false);
    setChosen(null);
  };

  const openAbout = (opener: HTMLElement) => {
    aboutOpener.current = opener;
    setShowAbout(true);
  };
  const closeAbout = () => {
    setShowAbout(false);
    aboutOpener.current?.focus();
    aboutOpener.current = null;
  };

  const runScan = useCallback(() => {
    setRunning(true);
    setError(null);
    api
      .runScan()
      .then(show)
      .catch(setError)
      .finally(() => setRunning(false));
  }, [show]);

  useEffect(() => {
    // The app works without a translated menu.
    api.setMenuLanguage(language).catch(() => {});
  }, [language]);

  useEffect(() => {
    // The app works without the menu entry.
    const listening = api.onAbout(() => setShowAbout(true)).catch(() => () => {});
    return () => void listening.then((stop) => stop());
  }, []);

  useEffect(() => {
    // Reuse the backend's last scan after a reload; scan on first start.
    api.getScanDetails().then(
      (stored) => (stored ? show(stored) : runScan()),
      () => runScan(),
    );
  }, [runScan, show]);

  const view = useMemo(() => (scan ? accessView(scan.report) : null), [scan]);
  const states = recorded?.history.states ?? [];
  const index = chosen ?? states.length - 1;
  const isPast = index < states.length - 1;
  const shown = useMemo(() => {
    if (!view || !recorded) {
      return view;
    }
    const { history, current } = recorded;
    const before = chosen !== null || isNews ? (history.states[index - 1] ?? null) : null;
    return isPast
      ? stateView(history.states[index], before, null, view.home)
      : stateView(current, before, view, view.home);
  }, [view, recorded, chosen, isNews, index, isPast]);
  const openAtStart = useMemo(() => new Set(shown ? initiallyOpen(shown.tree) : []), [shown]);
  const isOpen = (id: string) => toggled[id] ?? openAtStart.has(id);

  const folders = shown ? allNodes(shown.tree).flatMap((node) => node.location ?? []) : [];
  const computer = shown?.computer ?? null;
  // Without a (still valid) selection the first folder is shown.
  const selected =
    (selectedId === COMPUTER_ID ? computer : folders.find((folder) => folder.id === selectedId)) ??
    folders[0] ??
    computer;

  // Without any access left, the states before can still be looked at.
  const hasSidebar = Boolean(selected) || states.length > 1;

  return (
    <div className={hasSidebar ? "app" : "app app-empty"} data-update={states[index]?.afterUpdate != null}>
      {scan && shown && hasSidebar && (
        <div className="sidebar">
          <AccessTree
            view={shown}
            selectedId={selected?.id ?? null}
            isOpen={isOpen}
            onToggle={(id) => setToggled((previous) => ({ ...previous, [id]: !isOpen(id) }))}
            onSelect={setSelectedId}
          >
            {states.length > 0 && <HistoryBar states={states} index={index} onSelect={setChosen} />}
          </AccessTree>
          <CheckedAgents results={scan.report.results} onAbout={openAbout} />
        </div>
      )}
      <main>
        {scan && view && (
          <Toolbar
            scan={scan}
            view={view}
            running={running}
            onScan={runScan}
            onClearHistory={recorded || historyError !== null ? clearHistory : null}
          />
        )}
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
        {historyError !== null && (
          <p role="alert" className="banner banner-warning">
            {errorText(historyError, t)}
          </p>
        )}
        {recorded && states.length > 0 && (
          <HistoryNotices
            state={states[index]}
            compared={index > 0 && (chosen !== null || isNews)}
            onCurrent={isPast ? () => setChosen(null) : null}
            unreadable={isPast ? [] : recorded.unreadable}
          />
        )}
        {scan && !selected && <EmptyState results={scan.report.results} onAbout={openAbout} />}
        {view && selected && (
          <LocationDetail
            key={selected.id}
            location={selected}
            home={view.home}
            onComputer={computer && !computer.gone && selected !== computer ? () => setSelectedId(COMPUTER_ID) : null}
          />
        )}
      </main>
      {showAbout && <About onClose={closeAbout} />}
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
