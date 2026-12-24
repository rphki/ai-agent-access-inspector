import { useState } from "react";
import { api } from "../api";
import { useI18n } from "../i18n";
import type { DocPage } from "../types/report";
import { errorText } from "./errors";

/** Opens a page of official documentation in the browser. */
export function DocLink({ page, children }: { page: DocPage; children: string }) {
  return <WebLink open={() => api.openDocumentation(page)}>{children}</WebLink>;
}

/** A link that the backend opens in the browser. */
export function WebLink({ open, children }: { open: () => Promise<void>; children: string }) {
  const { t } = useI18n();
  const [error, setError] = useState<unknown>(null);
  const onClick = () => {
    setError(null);
    open().catch(setError);
  };
  return (
    <>
      <button type="button" role="link" className="plain link" title={t("rights.opensBrowser")} onClick={onClick}>
        {children}
      </button>
      {error !== null && <span role="alert"> {errorText(error, t)}</span>}
    </>
  );
}
