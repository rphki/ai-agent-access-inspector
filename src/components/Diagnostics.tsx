import { useI18n } from "../i18n";
import type { Diagnostic } from "../types/report";
import { Dialog } from "./Dialog";

export function DiagnosticsDialog({ diagnostics, onClose }: { diagnostics: Diagnostic[]; onClose: () => void }) {
  const { t, tm } = useI18n();
  return (
    <Dialog heading={t("overview.diagnostics")} onClose={onClose}>
      <ul className="diagnostics">
        {diagnostics.map((diagnostic, index) => (
          <li key={index} className={`level-${diagnostic.level}`}>
            <span className="badge">{t(`level.${diagnostic.level}`)}</span> {tm(diagnostic.message)}
            {diagnostic.file && (
              <div className="mono small muted">
                {diagnostic.file}
                {diagnostic.pointer && ` · ${diagnostic.pointer}`}
              </div>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
