import { useState } from "react";
import { COMPUTER_ID, locationWarnings, segments, tildify } from "../access";
import type { Location } from "../access";
import { api } from "../api";
import { useI18n } from "../i18n";
import { accessRows } from "../sources";
import { Changes } from "./AccessTree";
import { errorText } from "./errors";
import { ChevronIcon, WarningIcon } from "./icons";
import { ReviewQuestion } from "./ReviewQuestion";
import { SourceList } from "./SourceList";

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
  const [openRow, setOpenRow] = useState<string | null>(null);
  const isComputer = location.id === COMPUTER_ID;
  const path = tildify(location.path, home);
  const run = (action: Promise<unknown>) =>
    action.then(
      () => setError(""),
      (reason: unknown) => setError(errorText(reason, t)),
    );
  const [before, after] = t(location.gone ? "history.computerStays" : "detail.alsoComputer").split("{link}");
  // Of an earlier state only the access is known. The backend only opens what the last scan reported.
  const known = location.findings.length > 0;
  const warnings = locationWarnings(location);

  return (
    <section className="detail" aria-labelledby="detail-heading">
      <div className="detail-head">
        <h2 id="detail-heading">{isComputer ? t("tree.computer") : path === "~" ? "~" : segments(location.path).at(-1)}</h2>
        {isComputer ? (
          <p className="muted">{t("detail.computerHint")}</p>
        ) : !known ? (
          <p className="muted path">{path}</p>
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
        {accessRows(location, isComputer, home, t).map((row) => {
          const open = row.id === openRow;
          const content = (
            <>
              <span className="access-name">
                <span className="subject">{row.name}</span>
                {row.note && <span className="muted small">{row.note}</span>}
              </span>
              {row.change && (
                <>
                  {row.change.was && <span className="was muted small">{row.change.was}</span>}
                  <Changes more={row.change.more} less={row.change.less} />
                </>
              )}
              <span className={`pill pill-${row.label}`}>{t(`access.label.${row.label}`)}</span>
            </>
          );
          return (
            <li key={row.id} className={row.change?.gone ? "gone" : undefined}>
              {row.lines.length > 0 && !row.change?.gone ? (
                <button
                  type="button"
                  className="plain access-row"
                  aria-expanded={open}
                  onClick={() => setOpenRow(open ? null : row.id)}
                >
                  {content}
                  <ChevronIcon />
                </button>
              ) : (
                <div className="access-row">{content}</div>
              )}
              {open && <SourceList lines={row.lines} onOpen={(file) => run(api.openSourceFile(file))} />}
            </li>
          );
        })}
      </ul>

      {warnings.map((warning) => (
        <p key={warning.message.text} className={`warning warning-${warning.severity}`}>
          <WarningIcon />
          <span>{tm(warning.message)}</span>
        </p>
      ))}

      <ReviewQuestion location={location} path={path} />

      {onComputer && (
        <p className="muted">
          {before}
          <button type="button" className="plain link" onClick={onComputer}>
            {t("detail.alsoComputerLink")}
          </button>
          {after}
        </p>
      )}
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
