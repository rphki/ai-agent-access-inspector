import { useI18n } from "../i18n";
import { fileName } from "../sources";
import type { SourceLine } from "../sources";
import { OpenIcon } from "./icons";

/** Short lines on where access comes from, each with its configuration file. */
export function SourceList({ lines, onOpen }: { lines: SourceLine[]; onOpen: (file: string) => void }) {
  const { t, tm } = useI18n();
  return (
    <ul className="sources">
      {lines.map(({ id, title, detail, file, positions, findings }) => (
        <li key={id}>
          <div title={[...new Set(findings.map((finding) => tm(finding.explanation)))].join("\n")}>
            <div>{title}</div>
            <div className="muted small">{detail}</div>
          </div>
          {file !== null && (
            <button
              type="button"
              className="plain muted source-file"
              title={positions.join("\n")}
              aria-label={t("detail.openSourceLabel", { file: positions.join("; ") })}
              onClick={() => onOpen(file)}
            >
              <span>{fileName(file)}</span>
              <OpenIcon />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
