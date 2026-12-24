import { useState } from "react";
import { COMPUTER_ID, locationWarnings, segments, subjectId, tildify } from "../access";
import type { Location } from "../access";
import { api } from "../api";
import { useI18n } from "../i18n";
import type { Finding, FindingSource } from "../types/report";
import { errorText } from "./errors";
import { ChevronIcon, WarningIcon } from "./icons";
import { accessLabel, accessNotes, subjectName } from "./labels";

interface Props {
  location: Location;
  home: string | null;
  /** Selects the entry for the whole computer; not set if there is none. */
  onComputer: (() => void) | null;
}

/** Who may do what at the selected place, and why (SPEC.md, Details). */
export function LocationDetail({ location, home, onComputer }: Props) {
  const { t, tm } = useI18n();
  const [error, setError] = useState("");
  const isComputer = location.id === COMPUTER_ID;
  const path = tildify(location.path, home);
  const run = (action: Promise<unknown>) =>
    action.then(
      () => setError(""),
      (reason: unknown) => setError(errorText(reason, t)),
    );
  const [before, after] = t("detail.alsoComputer").split("{link}");
  // Protected folders are already named in the line below the agent.
  const sources = location.findings.filter((f) => f.explanation.key !== "finding.codex.protectedPath");

  return (
    <section className="detail" aria-labelledby="detail-heading">
      <div className="detail-head">
        <h2 id="detail-heading">{isComputer ? t("tree.computer") : path === "~" ? "~" : segments(location.path).at(-1)}</h2>
        {isComputer ? (
          <p className="muted">{t("detail.computerHint")}</p>
        ) : (
          <button
            type="button"
            className="plain muted path"
            title={t("detail.reveal")}
            aria-label={`${path}: ${t("detail.reveal")}`}
            onClick={() => run(api.openPathInFileManager(revealPath(location)))}
          >
            {path}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="banner banner-error">
          {error}
        </p>
      )}

      <ul className="access">
        {location.access.map((access) => {
          const label = accessLabel(access);
          const notes = accessNotes(access, t);
          return (
            <li key={subjectId(access.subject)}>
              <div>
                <div className="subject">{subjectName(access.subject, t)}</div>
                {notes && <div className="muted small">{notes}</div>}
              </div>
              <span className={`pill pill-${label}`}>{t(`access.label.${label}`)}</span>
            </li>
          );
        })}
      </ul>

      {locationWarnings(location).map((warning) => (
        <p key={warning.message.text} className={`warning warning-${warning.severity}`}>
          <WarningIcon />
          <span>{tm(warning.message)}</span>
        </p>
      ))}

      {onComputer && (
        <p className="muted">
          {before}
          <button type="button" className="plain link" onClick={onComputer}>
            {t("detail.alsoComputerLink")}
          </button>
          {after}
        </p>
      )}

      <details className="why">
        <summary>
          <ChevronIcon />
          {t("detail.why")}
        </summary>
        <Sources findings={sources} home={home} onOpen={(file) => run(api.openSourceFile(file))} />
        {location.folded.length > 0 && (
          <details className="folded">
            <summary>
              <ChevronIcon />
              {t("detail.folded", { count: location.folded.length })}
            </summary>
            <Sources findings={location.folded} home={home} showPath onOpen={(file) => run(api.openSourceFile(file))} />
          </details>
        )}
      </details>
    </section>
  );
}

/** The path as the report spells it, because the backend only accepts that. */
function revealPath(location: Location): string {
  const own = location.findings.find(
    (f) => f.target.basePath && segments(f.target.basePath).length === segments(location.path).length,
  );
  return own?.target.basePath ?? location.path;
}

interface SourcesProps {
  findings: Finding[];
  home: string | null;
  showPath?: boolean;
  onOpen: (file: string) => void;
}

/** Explanation and place in the configuration for each finding. */
export function Sources({ findings, home, showPath, onOpen }: SourcesProps) {
  const { t, tm } = useI18n();
  return (
    <ul className="sources">
      {findings.map((finding) => (
        <li key={finding.id}>
          <div>
            {showPath && <div className="mono">{tildify(finding.target.displayPath, home)}</div>}
            {tm(finding.explanation)}
          </div>
          {[finding.source, ...finding.additionalSources].map((source, index) => {
            const { file } = source;
            if (file === null) {
              return null;
            }
            const shown = tildify(file, home);
            return (
              <div key={index} className="source">
                <div className="mono small muted">
                  {shown}
                  <br />
                  {position(source, home)}
                  {source.documentation === "heuristic" && ` · ${t("detail.undocumented")}`}
                </div>
                <button
                  type="button"
                  className="secondary"
                  aria-label={t("detail.openSourceLabel", { file: shown })}
                  onClick={() => onOpen(file)}
                >
                  {t("detail.openSource")}
                </button>
              </div>
            );
          })}
        </li>
      ))}
    </ul>
  );
}

/** Readable form of a JSON pointer with its value, e.g. `permissions › allow: Read(~/docs/**)`. */
function position(source: FindingSource, home: string | null): string {
  const keys = (source.pointer ?? "")
    .split("/")
    .slice(1)
    .map((part) => tildify(part.replaceAll("~1", "/").replaceAll("~0", "~"), home));
  if (/^\d+$/.test(keys.at(-1) ?? "")) {
    keys.pop();
  }
  const value = source.rawValue === null ? "" : tildify(source.rawValue, home);
  const place = keys.join(" › ");
  return !value || keys.at(-1) === value ? place : place ? `${place}: ${value}` : value;
}
