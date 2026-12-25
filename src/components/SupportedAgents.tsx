import { useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { ScanResult } from "../types/report";
import { Dialog } from "./Dialog";
import { ChevronIcon, FoundIcon, NotFoundIcon } from "./icons";
import { RightsDialog } from "./RightsDialog";

/** The usual configuration folder, shown if no agent was found. */
const FOLDERS: Record<string, string> = {
  "claude-code": "~/.claude",
  codex: "~/.codex",
  "mistral-vibe": "~/.vibe",
};

const isFound = (result: ScanResult) => result.detection.status !== "notDetected";

const COLLAPSED_KEY = "agentsCollapsed";

function storedCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

interface Props {
  results: ScanResult[];
  /** Shows the About window; gets the button that asked for it. */
  onAbout: (opener: HTMLElement) => void;
}

/** Every agent the scan looked for, found or not, below the tree (SPEC.md, Checked agents). */
export function CheckedAgents({ results, onAbout }: Props) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState(storedCollapsed);
  const toggle = () => {
    setCollapsed(!collapsed);
    try {
      localStorage.setItem(COLLAPSED_KEY, String(!collapsed));
    } catch {
      // Not remembered; the choice still applies until the app is closed.
    }
  };
  return (
    <section className="checked-agents" aria-labelledby="checked-heading">
      <h2 id="checked-heading">
        <button type="button" className="plain" aria-expanded={!collapsed} onClick={toggle}>
          <span>{t(collapsed ? "scope.collapsed" : "scope.agents")}</span>
          <ChevronIcon />
        </button>
      </h2>
      {!collapsed && (
        <>
          <ul>
            {results.map((result) => (
              <AgentRow key={result.scanner.id} result={result} />
            ))}
          </ul>
          <Explanations results={results} onAbout={onAbout} />
        </>
      )}
    </section>
  );
}

/** Takes the place of tree and details if there is no entry to select. */
export function EmptyState({ results, onAbout }: Props) {
  const { t } = useI18n();
  const noAgent = !results.some(isFound);
  return (
    <section className="empty-state" aria-labelledby="empty-heading">
      <h1 id="empty-heading">{t(noAgent ? "state.noAgent" : "tree.empty")}</h1>
      {noAgent && <p className="muted">{t("state.noAgentHint")}</p>}
      <ul>
        {results.map((result) => (
          <AgentRow
            key={result.scanner.id}
            result={result}
            folder={noAgent ? FOLDERS[result.scanner.id] : undefined}
          />
        ))}
      </ul>
      <Explanations results={results} onAbout={onAbout} />
    </section>
  );
}

function AgentRow({ result, covers, folder }: { result: ScanResult; covers?: string; folder?: string }) {
  const { t } = useI18n();
  const found = isFound(result);
  return (
    <li className={found ? "agent-row" : "agent-row agent-missing"}>
      {found ? <FoundIcon /> : <NotFoundIcon />}
      <div>
        <div className="name">{result.scanner.name}</div>
        {covers && <div className="muted small">{covers}</div>}
      </div>
      {folder ? (
        <span className="muted mono">{folder}</span>
      ) : (
        <span className="muted small">{t(`detection.${result.detection.status}`)}</span>
      )}
    </li>
  );
}

/** Opens the explanations and the About window. */
function Explanations({ results, onAbout }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState<"scope" | "basics" | "isolate" | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(null);
    opener.current?.focus();
  };
  const link = (dialog: "scope" | "basics", heading: string) => (
    <button
      type="button"
      className="plain link"
      onClick={(event) => {
        opener.current = event.currentTarget;
        setOpen(dialog);
      }}
    >
      {t(heading)}
    </button>
  );
  return (
    <div className="explanations">
      {link("scope", "scope.heading")}
      {link("basics", "rights.heading")}
      <button type="button" className="plain link" onClick={(event) => onAbout(event.currentTarget)}>
        {t("about.open")}
      </button>
      {open === "scope" && <ScopeDialog results={results} onIsolate={() => setOpen("isolate")} onClose={close} />}
      {(open === "basics" || open === "isolate") && <RightsDialog start={open} onClose={close} />}
    </div>
  );
}

interface ScopeProps {
  results: ScanResult[];
  onIsolate: () => void;
  onClose: () => void;
}

/** Explains what the app can promise, what is checked and what is not. */
function ScopeDialog({ results, onIsolate, onClose }: ScopeProps) {
  const { t } = useI18n();
  return (
    <Dialog heading={t("scope.heading")} onClose={onClose}>
      <section className="disclaimer">
        <h3>{t("scope.disclaimer")}</h3>
        <p>{t("scope.disclaimer.source")}</p>
        <p>
          {t("scope.disclaimer.purpose")}{" "}
          <button type="button" className="plain link" onClick={onIsolate}>
            {t("scope.disclaimer.isolate")}
          </button>
        </p>
      </section>
      <p className="muted">{t("scope.intro")}</p>
      <ul>
        {results.map((result) => (
          <AgentRow key={result.scanner.id} result={result} covers={t(`scope.covers.${result.scanner.id}`)} />
        ))}
      </ul>
      <h3>{t("scope.notChecked")}</h3>
      <dl className="not-checked">
        {["editors", "chats", "runtime"].map((topic) => (
          <div key={topic}>
            <dt>{t(`scope.${topic}`)}</dt>
            <dd className="muted small">{t(`scope.${topic}.detail`)}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
