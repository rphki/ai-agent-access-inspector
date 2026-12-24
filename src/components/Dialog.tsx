import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useI18n } from "../i18n";

interface Props {
  heading: string;
  onClose: () => void;
  /** Buttons before "Close". */
  actions?: ReactNode;
  children: ReactNode;
}

/** A modal dialog that is open as long as it is rendered. */
export function Dialog({ heading, onClose, actions, children }: Props) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) {
      element.showModal();
    }
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="dialog-heading" onClose={onClose}>
      <h2 id="dialog-heading">{heading}</h2>
      <div className="dialog-body">{children}</div>
      <div className="actions">
        {actions}
        <button type="button" className="secondary" onClick={onClose}>
          {t("action.close")}
        </button>
      </div>
    </dialog>
  );
}
