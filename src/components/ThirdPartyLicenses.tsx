import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { loadLicenses } from "../licenses";
import type { Library, LicenseList } from "../licenses";
import { errorText } from "./errors";

/** All third-party libraries with their license texts. */
export function ThirdPartyLicenses({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  const [list, setList] = useState<LicenseList | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    loadLicenses().then(setList, setError);
  }, []);
  return (
    <>
      <h1>{t("about.licenses")}</h1>
      {error !== null && <p role="alert">{errorText(error, t)}</p>}
      {list && list.libraries.length === 0 && <p>{t("about.licensesMissing")}</p>}
      {list && (
        <ul className="licenses">
          {list.libraries.map((library) => (
            <li key={`${library.name} ${library.version}`}>
              <Entry library={library} texts={list.texts} />
            </li>
          ))}
        </ul>
      )}
      <div className="actions">
        <button type="button" className="secondary" onClick={onBack}>
          {t("about.back")}
        </button>
      </div>
    </>
  );
}

function Entry({ library, texts }: { library: Library; texts: string[] }) {
  const { t } = useI18n();
  // Several hundred long texts would make the window slow.
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <strong>{library.name}</strong> {library.version} <span className="muted small">{library.license}</span>
      </summary>
      {open && (
        <>
          <p className="small">{library.copyright.join("\n") || t("about.noCopyright")}</p>
          <p className="muted small">{library.source}</p>
          {library.texts.map((index) => (
            <pre key={index}>{texts[index]}</pre>
          ))}
        </>
      )}
    </details>
  );
}
