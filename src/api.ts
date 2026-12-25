// The only place that talks to the Tauri backend.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { History } from "./types/history";
import type { Language } from "./i18n";
import type { AppInfo, AppLink, CommandError, DocPage, ExportFormat, PathPrivacy, StoredScan } from "./types/report";

export const api = {
  runScan: () => invoke<StoredScan>("run_scan"),
  getScanDetails: () => invoke<StoredScan | null>("get_scan_details"),
  getAppInfo: () => invoke<AppInfo>("get_app_info"),
  openPathInFileManager: (path: string) => invoke<void>("open_path_in_file_manager", { path }),
  openSourceFile: (path: string) => invoke<void>("open_source_file", { path }),
  /** Opens a documentation page in the browser. */
  openDocumentation: (page: DocPage) => invoke<void>("open_documentation", { page }),
  /** Opens a page named in the About window in the browser. */
  openAppLink: (link: AppLink) => invoke<void>("open_app_link", { link }),
  /** Calls `show` when About is chosen in the menu; resolves to a function that stops it. */
  onAbout: (show: () => void) => listen("about", show),
  setMenuLanguage: (language: Language) => invoke<void>("set_menu_language", { language }),
  /** Opens a save dialog in the backend; resolves to the written path, or null if cancelled. */
  exportScan: (format: ExportFormat, privacy: PathPrivacy, translations: Record<string, string> | null) =>
    invoke<string | null>("export_scan", { format, privacy, translations }),
  /** `null` if nothing has been saved yet. */
  getHistory: () => invoke<History | null>("get_history"),
  saveHistory: (history: History) => invoke<void>("save_history", { history }),
  clearHistory: () => invoke<void>("clear_history"),
};

export function isCommandError(value: unknown): value is CommandError {
  return typeof value === "object" && value !== null && "kind" in value;
}
