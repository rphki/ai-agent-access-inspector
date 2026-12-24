import type { UnreadableAgent } from "../history";
import { useI18n } from "../i18n";
import { segments } from "../access";
import type { HistoryState } from "../types/history";
import { stateTime } from "./HistoryBar";

interface Props {
  /** The state shown, if its differences or its age need an explanation. */
  state: HistoryState;
  /** Differences from the state before are shown. */
  compared: boolean;
  /** Set if a newer state exists. */
  onCurrent: (() => void) | null;
  unreadable: UnreadableAgent[];
}

/** What to know about the state shown (SPEC.md, History). */
export function HistoryNotices({ state, compared, onCurrent, unreadable }: Props) {
  const { t, language } = useI18n();
  const update = compared ? state.afterUpdate : null;
  return (
    <div role="status">
      {unreadable.map(({ agentName: agent, files }) => (
        <div key={agent} className="notice">
          <div>
            <strong>{t("history.unreadable", { agent })}</strong>
            <p className="muted">
              {t("history.unreadableHint", { agent, files: files.map((file) => segments(file).at(-1)).join(", ") })}
            </p>
          </div>
        </div>
      ))}
      {(update !== null || onCurrent) && (
        <div className="notice">
          <div>
            <strong>{update === null ? t("history.past") : t("history.update", { version: update })}</strong>
            <p className="muted">{update === null ? stateTime(state, language, t) : t("history.updateHint")}</p>
          </div>
          {onCurrent && (
            <button type="button" className="secondary" onClick={onCurrent}>
              {t("history.toCurrent")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
