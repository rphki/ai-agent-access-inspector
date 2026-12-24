import { useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { ScanResult } from "../types/report";
import { Dialog } from "./Dialog";
import { FoundIcon, NotFoundIcon } from "./icons";

/** The usual configuration folder, shown if no agent was found. */
const FOLDERS: Record<string, string> = {
  "claude-code": "~/.claude",
  codex: "~/.codex",
  "mistral-vibe": "~/.vibe",
};

const isFound = (result: ScanResult) => result.detection.status !== "notDetected";

/** Every agent the scan looked for, found or not, below the tree (SPEC.md, Checked agents). */
export function CheckedAgents({ results }: { results: ScanResult[] }) {
  const { t } = useI18n();
  return (
    <section className="checked-agents" aria-labelledby="checked-heading">
      <h2 id="checked-heading">{t("scope.agents")}</h2>
      <ul>
        {results.map((result) => (
          <AgentRow key={result.scanner.id} result={result} />
        ))}
      </ul>
      <ScopeButton results={results} />
    </section>
  );
}

/** Takes the place of tree and details if there is no entry to select. */
export function EmptyState({ results }: { results: ScanResult[] }) {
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
      <ScopeButton results={results} />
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

/** Opens the explanation of what is checked and what is not. */
function ScopeButton({ results }: { results: ScanResult[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <>
      <button ref={button} type="button" className="plain link" onClick={() => setOpen(true)}>
        {t("scope.heading")}
      </button>
      {open && (
        <Dialog heading={t("scope.heading")} onClose={close}>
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
      )}
    </>
  );
}
