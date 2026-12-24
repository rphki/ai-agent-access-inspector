import { useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { useI18n } from "../i18n";
import type { DocPage } from "../types/report";
import { Dialog } from "./Dialog";
import { DocLink } from "./DocLink";

interface AgentGuide {
  /** Scanner id, also part of the text keys. */
  id: string;
  name: string;
  userFiles: string[];
  projectFile?: string;
  /** Text key suffix and page. */
  docs: [string, DocPage][];
}

const AGENTS: AgentGuide[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    userFiles: ["~/.claude/settings.json"],
    projectFile: ".claude/settings.json",
    docs: [
      ["permissions", "claudePermissions"],
      ["sandbox", "claudeSandbox"],
    ],
  },
  {
    id: "codex",
    name: "Codex",
    userFiles: ["~/.codex/config.toml", "~/.codex/rules/"],
    docs: [
      ["sandbox", "codexSandbox"],
      ["rules", "codexRules"],
    ],
  },
  {
    id: "mistral-vibe",
    name: "Mistral Vibe",
    userFiles: ["~/.vibe/config.toml"],
    projectFile: ".vibe/config.toml",
    docs: [
      ["permissions", "vibePermissions"],
      ["settings", "vibeConfiguration"],
    ],
  },
];

const TABS = ["basics", ...AGENTS.map((agent) => agent.id), "isolate"];

/** Explains how far the permissions of the agents can be relied on. */
export function RightsDialog({ start = "basics", onClose }: { start?: "basics" | "isolate"; onClose: () => void }) {
  const { t } = useI18n();
  const [tab, setTab] = useState<string>(start);
  const tabs = useRef<HTMLDivElement>(null);
  const agent = AGENTS.find(({ id }) => id === tab);

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (step) {
      const next = (TABS.indexOf(tab) + step + TABS.length) % TABS.length;
      setTab(TABS[next]);
      tabs.current?.querySelectorAll("button")[next].focus();
    }
  };

  return (
    <Dialog heading={t("rights.heading")} onClose={onClose}>
      <div ref={tabs} role="tablist" aria-label={t("rights.heading")} className="tabs" onKeyDown={onKeyDown}>
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`rights-tab-${id}`}
            aria-selected={id === tab}
            aria-controls="rights-panel"
            tabIndex={id === tab ? 0 : -1}
            className="plain"
            onClick={() => setTab(id)}
          >
            {AGENTS.find((entry) => entry.id === id)?.name ?? t(`rights.${id}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="rights-panel" aria-labelledby={`rights-tab-${tab}`} className="rights">
        {tab === "basics" && <Basics onIsolate={() => setTab("isolate")} />}
        {agent && <Agent agent={agent} />}
        {tab === "isolate" && <Isolate />}
      </div>
    </Dialog>
  );
}

/** The three ways to limit an agent, from weak to strong. */
function Basics({ onIsolate }: { onIsolate: () => void }) {
  const { t } = useI18n();
  return (
    <>
      <p>{t("rights.basics.intro")}</p>
      {["rules", "sandbox", "container"].map((level) => (
        <section key={level} className="level">
          <h3>{t(`rights.basics.${level}`)}</h3>
          <span className="pill">{t(`rights.basics.${level}.by`)}</span>
          <p>{t(`rights.basics.${level}.detail`)}</p>
        </section>
      ))}
      <p>
        {t("rights.basics.advice")}{" "}
        <button type="button" className="plain link" onClick={onIsolate}>
          {t("rights.basics.how")}
        </button>
      </p>
    </>
  );
}

function Agent({ agent }: { agent: AgentGuide }) {
  const { t } = useI18n();
  return (
    <>
      <p>{t(`rights.${agent.id}.intro`)}</p>
      <dl className="facts">
        {["rules", "sandbox", "pro", "con"].map((fact) => (
          <Fact key={fact} label={t(`rights.${fact}`)}>
            {t(`rights.${agent.id}.${fact}`)}
          </Fact>
        ))}
        <Fact label={t("rights.files")}>
          {agent.userFiles.map((file) => (
            <div key={file} className="mono">
              {file}
            </div>
          ))}
          {agent.projectFile && (
            <div>
              {t("rights.inProject")} <span className="mono">{agent.projectFile}</span>
            </div>
          )}
        </Fact>
        <Fact label={t("rights.docs")}>
          <span className="doc-links">
            {agent.docs.map(([label, page]) => (
              <DocLink key={page} page={page}>
                {t(`rights.docs.${label}`)}
              </DocLink>
            ))}
          </span>
        </Fact>
      </dl>
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** How to run an agent in Docker Sandboxes, and what that does not protect. */
function Isolate() {
  const { t } = useI18n();
  return (
    <>
      <p>{t("rights.isolate.intro")}</p>
      <ol className="steps">
        <li>
          <h3>{t("rights.isolate.install")}</h3>
          <p>
            <DocLink page="dockerInstall">{t("rights.isolate.installGuide")}</DocLink>{" "}
            {t("rights.isolate.systems")}
          </p>
        </li>
        <li>
          <h3>{t("rights.isolate.signIn")}</h3>
          <p>
            <code>sbx login</code>
          </p>
        </li>
        <li>
          <h3>{t("rights.isolate.start")}</h3>
          <p>
            <code>sbx run claude</code> {t("rights.isolate.or")} <code>sbx run codex</code>
          </p>
          <p>
            {t("rights.isolate.vibe")} <DocLink page="dockerVibe">{t("rights.isolate.guide")}</DocLink>
          </p>
        </li>
      </ol>
      <section>
        <h3>{t("rights.isolate.limits")}</h3>
        <p>{t("rights.isolate.limits.detail")}</p>
      </section>
      <p className="muted doc-links">
        {t("rights.isolate.devContainer")}
        <DocLink page="claudeDevContainer">Claude Code</DocLink>
        <DocLink page="codexSecurity">Codex</DocLink>
      </p>
    </>
  );
}
