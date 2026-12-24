import { useEffect, useRef, useState } from "react";
import { HIDDEN_REASONS } from "../access";
import type { AccessView } from "../access";
import { LANGUAGES, useI18n } from "../i18n";
import type { Language } from "../i18n";
import { allDiagnostics } from "../report";
import type { StoredScan } from "../types/report";
import { AgentsDialog } from "./AgentsDialog";
import { ClearHistoryDialog } from "./ClearHistoryDialog";
import { DiagnosticsDialog } from "./Diagnostics";
import { ExportDialog } from "./ExportDialog";
import { HiddenDialog } from "./HiddenDialog";
import { MoreIcon, ScanIcon } from "./icons";

interface Props {
  scan: StoredScan;
  view: AccessView;
  running: boolean;
  onScan: () => void;
  /** Deletes the history; `null` if there is none. */
  onClearHistory: (() => Promise<void>) | null;
}

type OpenDialog = "export" | "agents" | "hidden" | "diagnostics" | "history";

/** Scan button and the menu for everything that is not needed at first sight. */
export function Toolbar({ scan, view, running, onScan, onClearHistory }: Props) {
  const { t, language, setLanguage } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const onPointer = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const diagnostics = allDiagnostics(scan.report);
  const hiddenCount = HIDDEN_REASONS.reduce((sum, reason) => sum + view.hidden[reason].length, 0);
  const lastScan = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(scan.finishedAt),
  );
  const show = (next: OpenDialog) => {
    setMenuOpen(false);
    setDialog(next);
  };
  const close = () => {
    setDialog(null);
    menuButton.current?.focus();
  };

  return (
    <div className="toolbar">
      <button
        type="button"
        className="plain icon-button"
        aria-label={t("action.scanAgain")}
        title={t("action.scanAgain")}
        disabled={running}
        onClick={onScan}
      >
        <ScanIcon />
      </button>
      <div ref={menu} className="menu-anchor">
        <button
          ref={menuButton}
          type="button"
          className="plain icon-button"
          aria-label={t("menu.label")}
          title={t("menu.label")}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <MoreIcon />
        </button>
        {menuOpen && (
          <div className="menu">
            <button type="button" className="plain" onClick={() => show("export")}>
              {t("action.export")}
            </button>
            <button type="button" className="plain" onClick={() => show("agents")}>
              {t("menu.agents")}
            </button>
            {hiddenCount > 0 && (
              <button type="button" className="plain" onClick={() => show("hidden")}>
                {t("menu.hidden", { count: hiddenCount })}
              </button>
            )}
            {diagnostics.length > 0 && (
              <button type="button" className="plain" onClick={() => show("diagnostics")}>
                {t("menu.diagnostics", { count: diagnostics.length })}
              </button>
            )}
            {onClearHistory && (
              <button type="button" className="plain" onClick={() => show("history")}>
                {t("menu.clearHistory")}
              </button>
            )}
            <label>
              {t("app.language")}
              <select value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {t(`language.${lang}`)}
                  </option>
                ))}
              </select>
            </label>
            <p className="muted small">{t("menu.lastScan", { time: lastScan })}</p>
          </div>
        )}
      </div>
      {dialog === "history" && onClearHistory && <ClearHistoryDialog onClear={onClearHistory} onClose={close} />}
      {dialog === "export" && <ExportDialog onClose={close} />}
      {dialog === "agents" && <AgentsDialog results={scan.report.results} onClose={close} />}
      {dialog === "hidden" && <HiddenDialog view={view} onClose={close} />}
      {dialog === "diagnostics" && <DiagnosticsDialog diagnostics={diagnostics} onClose={close} />}
    </div>
  );
}
