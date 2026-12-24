import { useI18n } from "../i18n";
import type { ScanResult } from "../types/report";
import { Dialog } from "./Dialog";

/** Which agents were found and their main settings. */
export function AgentsDialog({ results, onClose }: { results: ScanResult[]; onClose: () => void }) {
  const { t, tm } = useI18n();
  return (
    <Dialog heading={t("overview.agents")} onClose={onClose}>
      {results.map(({ scanner, detection, summary }) => (
        <section key={scanner.id} className="agent">
          <h3>{scanner.name}</h3>
          <p className="muted small">
            {t(`detection.${detection.status}`)}
            {detection.version && ` · ${t("overview.version", { version: detection.version })}`}
            {detection.evidence.length > 0 && ` · ${t("overview.evidence")}: ${detection.evidence.join(", ")}`}
          </p>
          {summary.length > 0 && (
            <dl aria-label={t("overview.summary")}>
              {summary.map((entry) => (
                <div key={entry.key}>
                  <dt>{tm(entry.label)}</dt>
                  <dd>{tm(entry.value)}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      ))}
    </Dialog>
  );
}
