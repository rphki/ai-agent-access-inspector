import { useEffect, useState } from "react";
import icon from "../src-tauri/icons/128x128@2x.png";
import { api } from "./api";
import { WebLink } from "./components/DocLink";
import { errorText } from "./components/errors";
import { ThirdPartyLicenses } from "./components/ThirdPartyLicenses";
import { useI18n } from "./i18n";
import type { AppInfo, AppLink } from "./types/report";

/** Content of the About window. */
export function About() {
  const { t } = useI18n();
  const [app, setApp] = useState<AppInfo | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [showLicenses, setShowLicenses] = useState(false);
  useEffect(() => {
    api.getAppInfo().then(setApp, setError);
  }, []);

  if (showLicenses) {
    return <ThirdPartyLicenses onBack={() => setShowLicenses(false)} />;
  }
  return (
    <main className="about">
      <img src={icon} alt="" width={96} height={96} />
      {error !== null && <p role="alert">{errorText(error, t)}</p>}
      {app && (
        <div>
          <h1>{app.productName}</h1>
          <p className="muted">{t("overview.version", { version: app.version })}</p>
        </div>
      )}
      {/* The same in every language. */}
      <p className="small">
        Copyright 2026 Raphael Kirchner
        <br />
        Code: Apache-2.0, icon: all rights reserved
      </p>
      <p>
        <WebLink open={() => api.openAppLink("repository")}>GitHub</WebLink>
      </p>
      <button type="button" className="secondary" onClick={() => setShowLicenses(true)}>
        {t("about.licenses")}
      </button>
      <div className="about-author small">
        <Sentence text={t("about.workshops")} link="workshops" address="rphki.com" />
        <Sentence text={t("about.consulting")} link="consulting" address="customwebcode.com" />
      </div>
    </main>
  );
}

function Sentence({ text, link, address }: { text: string; link: AppLink; address: string }) {
  const [before, after] = text.split("{link}");
  return (
    <p>
      {before}
      <WebLink open={() => api.openAppLink(link)}>{address}</WebLink>
      {after}
    </p>
  );
}
