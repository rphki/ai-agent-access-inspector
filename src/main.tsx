import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { About } from "./About";
import App, { ErrorBoundary } from "./App";
import { I18nProvider, initialLanguage, translate } from "./i18n";
import "./App.css";

// The About window loads the same page, see `src-tauri/src/about.rs`.
const isAbout = window.location.hash === "#about";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary fallback={<p role="alert">{translate(initialLanguage(), "ui.state.internalError")}</p>}>
      <I18nProvider>
        {isAbout ? <About /> : <App />}
      </I18nProvider>
    </ErrorBoundary>
  </StrictMode>,
);
