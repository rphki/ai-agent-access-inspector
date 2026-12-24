import { useRef, useState } from "react";
import type { Location } from "../access";
import { useI18n } from "../i18n";
import { question } from "../question";
import type { DocPage } from "../types/report";
import { DocLink } from "./DocLink";
import { ChevronIcon } from "./icons";

/** What each agent's documentation says about limiting its permissions. */
const PAGES: Record<string, DocPage> = {
  "claude-code": "claudePermissions",
  codex: "codexSandbox",
  "mistral-vibe": "vibePermissions",
};

/** Asks below a warning whether the access is needed; closed until clicked. */
export function ReviewQuestion({ location, path }: { location: Location; path: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<boolean | null>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const asked = question(location, path, t);
  if (!asked) {
    return null;
  }
  const copy = () =>
    navigator.clipboard.writeText(asked.prompt).then(
      () => setCopied(true),
      () => {
        // Selected, so that it only takes the usual shortcut.
        if (text.current) getSelection()?.selectAllChildren(text.current);
        setCopied(false);
      },
    );
  return (
    <div className="question">
      <button
        type="button"
        className="plain muted"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setCopied(null);
        }}
      >
        {t("question.heading")}
        <ChevronIcon />
      </button>
      {open && (
        <div className="question-body">
          <p>{t("question.intro")}</p>
          <p ref={text} className="prompt">
            {asked.prompt}
          </p>
          <div className="question-actions">
            <button type="button" className="secondary" onClick={copy}>
              {t(copied ? "question.copied" : "question.copy")}
            </button>
            {asked.agents
              .filter(({ id }) => id in PAGES)
              .map(({ id, name }) => (
                <DocLink key={id} page={PAGES[id]}>
                  {t("question.docs", { agent: name })}
                </DocLink>
              ))}
          </div>
          {copied === false && <p role="alert">{t("question.copyFailed")}</p>}
        </div>
      )}
    </div>
  );
}
