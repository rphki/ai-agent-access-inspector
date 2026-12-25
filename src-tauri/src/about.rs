//! The About window and the menu entry that opens it: in the application menu
//! on macOS, in a Help menu on Windows and Linux.

use std::sync::Mutex;

use serde::Deserialize;
#[cfg(not(target_os = "macos"))]
use tauri::menu::Submenu;
use tauri::menu::{Menu, MenuEvent, MenuItem};
use tauri::{AppHandle, Emitter, Manager, Runtime};

const MENU_ID: &str = "about";
/// Event for the frontend, see `onAbout` in `src/api.ts`.
const ABOUT_EVENT: &str = "about";

/// Languages of the GUI, see `src/i18n.tsx`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Language {
    En,
    De,
}

impl Language {
    fn about(self, app_name: &str) -> String {
        match self {
            Self::En => format!("About {app_name}"),
            Self::De => format!("Über {app_name}"),
        }
    }

    #[cfg(not(target_os = "macos"))]
    fn help(self) -> &'static str {
        match self {
            Self::En => "Help",
            Self::De => "Hilfe",
        }
    }
}

/// Language of the menu. English until the frontend reports the chosen one.
struct MenuLanguage(Mutex<Language>);

/// A page the About window may open. The frontend is not trusted: it only
/// names a page from this list and never passes an address. `AppLink` in
/// `src/types/report.ts` holds the same names.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AppLink {
    Repository,
    Workshops,
    Consulting,
}

impl AppLink {
    pub fn url(self) -> &'static str {
        match self {
            Self::Repository => env!("CARGO_PKG_REPOSITORY"),
            Self::Workshops => "https://rphki.com",
            Self::Consulting => "https://customwebcode.com",
        }
    }
}

/// The menu at the start of the application.
pub fn menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    app.manage(MenuLanguage(Mutex::new(Language::En)));
    build_menu(app, Language::En)
}

/// macOS keeps the default menu, with our own About entry; Windows and Linux
/// only get a Help menu.
fn build_menu<R: Runtime>(app: &AppHandle<R>, language: Language) -> tauri::Result<Menu<R>> {
    let title = language.about(&app.package_info().name);
    let item = MenuItem::with_id(app, MENU_ID, title, true, None::<&str>)?;

    #[cfg(target_os = "macos")]
    {
        let menu = Menu::default(app)?;
        if let Some(app_menu) = menu.items()?.first().and_then(|first| first.as_submenu()) {
            app_menu.remove_at(0)?;
            app_menu.insert(&item, 0)?;
        }
        Ok(menu)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let help = Submenu::with_items(app, language.help(), true, &[&item])?;
        Menu::with_items(app, &[&help])
    }
}

/// Shows the menu in the language of the GUI. The menu is replaced, because
/// changing the text of a submenu has no effect on Linux.
pub fn set_language<R: Runtime>(app: &AppHandle<R>, language: Language) -> tauri::Result<()> {
    let state = app.state::<MenuLanguage>();
    if std::mem::replace(&mut *lock(&state.0), language) == language {
        return Ok(());
    }
    app.set_menu(build_menu(app, language)?)?;
    Ok(())
}

/// Tells the frontend to show the About window, which is a dialog in the main
/// window (`src/About.tsx`).
pub fn on_menu_event<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    if event.id() != MENU_ID {
        return;
    }
    if let Err(error) = show(app) {
        eprintln!("The About window could not be opened: {error}");
    }
}

fn show<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window("main") {
        window.unminimize()?;
        window.set_focus()?;
    }
    app.emit(ABOUT_EVENT, ())
}

/// The language is still valid if a holder of the lock panicked.
fn lock(language: &Mutex<Language>) -> std::sync::MutexGuard<'_, Language> {
    language
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(value: &str) -> Result<AppLink, serde_json::Error> {
        serde_json::from_value(serde_json::Value::String(value.into()))
    }

    #[test]
    fn opens_only_the_three_known_pages() {
        let url = |name| parse(name).unwrap().url();
        assert_eq!(
            url("repository"),
            "https://github.com/rphki/ai-agent-access-inspector"
        );
        assert_eq!(url("workshops"), "https://rphki.com");
        assert_eq!(url("consulting"), "https://customwebcode.com");
        assert!(parse("https://example.com").is_err());
    }

    #[test]
    fn names_the_menu_entry_in_both_languages() {
        assert_eq!(Language::En.about("App"), "About App");
        assert_eq!(Language::De.about("App"), "Über App");
    }
}
