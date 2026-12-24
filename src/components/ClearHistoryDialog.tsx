import { useState } from "react";
import { useI18n } from "../i18n";
import { Dialog } from "./Dialog";
import { errorText } from "./errors";

/** Asks before the history is deleted, because that cannot be undone. */
export function ClearHistoryDialog({ onClear, onClose }: { onClear: () => Promise<void>; onClose: () => void }) {
  const { t } = useI18n();
  const [error, setError] = useState("");
  const clear = () => onClear().then(onClose, (reason: unknown) => setError(errorText(reason, t)));
  return (
    <Dialog
      heading={t("history.clear")}
      onClose={onClose}
      actions={
        <button type="button" onClick={clear}>
          {t("history.clear")}
        </button>
      }
    >
      <p>{t("history.clearHint")}</p>
      {error && <p role="alert">{error}</p>}
    </Dialog>
  );
}
