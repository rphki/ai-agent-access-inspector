import { useState } from "react";
import { api } from "../api";
import { useI18n } from "../i18n";
import type { DocPage } from "../types/report";
import { errorText } from "./errors";

/** Opens a page of official documentation in the browser. */
export function DocLink({ page, children }: { page: DocPage; children: string }) {
  const { t } = useI18n();
  const [error, setError] = useState<unknown>(null);
  const open = () => {
    setError(null);
    api.openDocumentation(page).catch(setError);
  };
  return (
    <>
      <button type="button" role="link" className="plain link" title={t("rights.opensBrowser")} onClick={open}>
        {children}
      </button>
      {error !== null && <span role="alert"> {errorText(error, t)}</span>}
    </>
  );
}
