import { useState } from "react";
import { HIDDEN_REASONS } from "../access";
import type { AccessView } from "../access";
import { api } from "../api";
import { useI18n } from "../i18n";
import { hiddenLines } from "../sources";
import { Dialog } from "./Dialog";
import { errorText } from "./errors";
import { SourceList } from "./SourceList";

/** Findings without a place in the tree, by reason. */
export function HiddenDialog({ view, onClose }: { view: AccessView; onClose: () => void }) {
  const { t } = useI18n();
  const [error, setError] = useState("");
  const open = (file: string) =>
    api.openSourceFile(file).then(
      () => setError(""),
      (reason: unknown) => setError(errorText(reason, t)),
    );
  return (
    <Dialog heading={t("hidden.heading")} onClose={onClose}>
      <p className="muted">{t("hidden.intro")}</p>
      {error && <p role="alert">{error}</p>}
      {HIDDEN_REASONS.filter((reason) => view.hidden[reason].length > 0).map((reason) => (
        <section key={reason}>
          <h3>{t(`hidden.${reason}`)}</h3>
          <SourceList lines={hiddenLines(view.hidden[reason], view.home, t)} onOpen={open} />
        </section>
      ))}
    </Dialog>
  );
}
