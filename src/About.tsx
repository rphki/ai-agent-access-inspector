import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import icon from "../src-tauri/icons/128x128@2x.png";
import { api } from "./api";
import { WebLink } from "./components/DocLink";
import { errorText } from "./components/errors";
import { ThirdPartyLicenses } from "./components/ThirdPartyLicenses";
import { useI18n } from "./i18n";
import photo from "./photo/raphael-kirchner.webp";
import type { AppInfo } from "./types/report";

/** The About window: a dialog without a close button, closed with Esc or a click beside it. */
export function About({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [app, setApp] = useState<AppInfo | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [showLicenses, setShowLicenses] = useState(false);
  useEffect(() => {
    api.getAppInfo().then(setApp, setError);
  }, []);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) {
      element.showModal();
    }
    // Otherwise the first link has the focus, or nothing after a change of the view.
    element?.focus();
  }, [showLicenses]);

  /** The backdrop belongs to the dialog, so only the position tells the two apart. */
  const onPointerDown = (event: PointerEvent<HTMLDialogElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className={showLicenses ? "about about-licenses" : "about"}
      aria-label={t("about.title")}
      onPointerDown={onPointerDown}
      onClose={onClose}
    >
      {showLicenses ? (
        <ThirdPartyLicenses onBack={() => setShowLicenses(false)} />
      ) : (
        <>
          <header>
            <div>
              <h1>{app?.productName}</h1>
              {app && <p className="muted">{t("overview.version", { version: app.version })}</p>}
            </div>
            <img className="about-icon" src={icon} alt="" />
          </header>
          {error !== null && <p role="alert">{errorText(error, t)}</p>}
          {/* The same in every language. */}
          <p>
            Copyright 2026 Raphael Kirchner
            <br />
            Licence: Apache-2.0 • Icon &amp; photo: all rights reserved
            <br />
            Powered by{" "}
            <button type="button" className="plain link" onClick={() => setShowLicenses(true)}>
              open source software
            </button>
          </p>
          <p>
            <WebLink open={() => api.openAppLink("repository")}>github.com/rphki/ai-agent-access-inspector</WebLink>
          </p>
          <section>
            <p>
              {t("about.built")}
              <br />
              {t("about.workshops")} <WebLink open={() => api.openAppLink("workshops")}>rphki.com</WebLink>
            </p>
            <p>
              {t("about.consulting")}
              <br />
              <WebLink open={() => api.openAppLink("consulting")}>customwebcode.com</WebLink>
            </p>
            <img className="about-photo" src={photo} alt="Raphael Kirchner" />
          </section>
        </>
      )}
    </dialog>
  );
}
