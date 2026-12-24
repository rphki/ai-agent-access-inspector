//! The history of access states: one JSON file in the application's own data
//! directory. The frontend decides what a state contains and when one is
//! added; this module only accepts the known fields, limits the number of
//! states and never lets the frontend choose the path.

use std::collections::BTreeMap;
use std::fs;
use std::io::{self, Write};
use std::path::Path;

use inspector_core::platform::OperatingSystem;
use serde::{Deserialize, Serialize};

use super::{CommandError, ErrorKind};

pub const FILE_NAME: &str = "history.json";
const FORMAT_VERSION: u32 = 1;
/// Older states are dropped.
const MAX_STATES: usize = 100;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct History {
    format_version: u32,
    /// Application version of the last scan.
    app_version: String,
    /// Oldest first.
    states: Vec<State>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct State {
    /// Milliseconds since the Unix epoch.
    saved_at: u64,
    operating_system: OperatingSystem,
    after_update: Option<String>,
    places: Vec<Place>,
    missing: Vec<String>,
    /// Files that could not be read, by agent.
    broken: BTreeMap<String, Vec<String>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Place {
    /// `None` for the whole computer.
    path: Option<String>,
    is_file: bool,
    access: Vec<Access>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Access {
    subject: Subject,
    /// 0: none, 1: after a prompt, 2: without a prompt.
    read: u8,
    write: u8,
    inherited_from: Option<String>,
    shell: bool,
    patterns: Vec<String>,
    only_patterns: bool,
    read_only: Vec<String>,
    blocked: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Subject {
    agent_id: String,
    agent_name: String,
    mcp_server: Option<String>,
    plugin: Option<String>,
}

/// `None` if nothing has been saved yet. A file that cannot be understood is
/// an error, so that it is not replaced by a new history.
pub fn load(directory: &Path) -> Result<Option<History>, CommandError> {
    let path = directory.join(FILE_NAME);
    let unreadable = |reason: String| {
        CommandError::new(
            ErrorKind::HistoryUnreadable,
            format!("{}: {reason}", path.display()),
        )
    };
    let content = match fs::read(&path) {
        Ok(content) => content,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(unreadable(e.to_string())),
    };
    let history: History =
        serde_json::from_slice(&content).map_err(|e| unreadable(e.to_string()))?;
    if history.format_version != FORMAT_VERSION {
        return Err(unreadable(format!(
            "format version {}",
            history.format_version
        )));
    }
    Ok(Some(history))
}

pub fn save(directory: &Path, mut history: History) -> Result<(), CommandError> {
    let excess = history.states.len().saturating_sub(MAX_STATES);
    history.states.drain(..excess);
    history.format_version = FORMAT_VERSION;
    let path = directory.join(FILE_NAME);
    let write = || -> io::Result<()> {
        let content = serde_json::to_vec(&history)?;
        fs::create_dir_all(directory)?;
        // Written next to the old file and then moved over it, so that an
        // interruption never leaves half a file.
        let temporary = directory.join(format!("{FILE_NAME}.tmp"));
        remove_if_present(&temporary)?;
        let mut options = fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
        let mut file = options.open(&temporary)?;
        file.write_all(&content)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&temporary, &path)
    };
    write().map_err(|e| not_written(&path, &e))
}

pub fn clear(directory: &Path) -> Result<(), CommandError> {
    let path = directory.join(FILE_NAME);
    remove_if_present(&directory.join(format!("{FILE_NAME}.tmp")))
        .and_then(|()| remove_if_present(&path))
        .map_err(|e| not_written(&path, &e))
}

fn remove_if_present(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

fn not_written(path: &Path, error: &io::Error) -> CommandError {
    CommandError::new(
        ErrorKind::HistoryNotWritten,
        format!("{}: {error}", path.display()),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    /// A directory that does not exist yet, removed when dropped.
    struct TempDir(PathBuf);

    impl TempDir {
        fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!(
                "inspector-gui-history-{}-{name}",
                std::process::id()
            ));
            let _ = fs::remove_dir_all(&dir);
            Self(dir)
        }

        fn write(&self, content: &str) {
            fs::create_dir_all(&self.0).unwrap();
            fs::write(self.0.join(FILE_NAME), content).unwrap();
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    /// As the frontend sends it (`src/types/history.ts`).
    fn history(states: usize) -> History {
        let state = |saved_at: usize| {
            serde_json::json!({
                "savedAt": saved_at,
                "operatingSystem": "linux",
                "afterUpdate": null,
                "places": [{
                    "path": "/home/alice/app",
                    "isFile": false,
                    "access": [{
                        "subject": {
                            "agentId": "claude-code",
                            "agentName": "Claude Code",
                            "mcpServer": null,
                            "plugin": null
                        },
                        "read": 2,
                        "write": 1,
                        "inheritedFrom": null,
                        "shell": false,
                        "patterns": [],
                        "onlyPatterns": false,
                        "readOnly": [".git"],
                        "blocked": []
                    }]
                }],
                "missing": [],
                "broken": { "codex": ["/home/alice/.codex/config.toml"] }
            })
        };
        serde_json::from_value(serde_json::json!({
            "formatVersion": 1,
            "appVersion": "0.7.0",
            "states": (0..states).map(state).collect::<Vec<_>>()
        }))
        .unwrap()
    }

    #[test]
    fn saves_loads_and_clears() {
        let dir = TempDir::new("round-trip");
        assert_eq!(load(&dir.0).unwrap(), None);
        save(&dir.0, history(1)).unwrap();
        save(&dir.0, history(2)).unwrap();
        assert_eq!(load(&dir.0).unwrap(), Some(history(2)));
        let files: Vec<_> = fs::read_dir(&dir.0).unwrap().collect();
        assert_eq!(files.len(), 1, "no temporary file is left");
        clear(&dir.0).unwrap();
        assert_eq!(load(&dir.0).unwrap(), None);
        clear(&dir.0).unwrap();
    }

    #[test]
    fn keeps_the_newest_states() {
        let dir = TempDir::new("limit");
        save(&dir.0, history(MAX_STATES + 3)).unwrap();
        let states = load(&dir.0).unwrap().unwrap().states;
        assert_eq!(states.len(), MAX_STATES);
        assert_eq!(states[0].saved_at, 3);
    }

    #[test]
    fn rejects_what_it_does_not_understand() {
        let dir = TempDir::new("unreadable");
        for content in [
            "{ not json",
            "{}",
            r#"{"formatVersion":2,"appVersion":"9.0.0","states":[]}"#,
        ] {
            dir.write(content);
            let error = load(&dir.0).unwrap_err();
            assert_eq!(error.kind, ErrorKind::HistoryUnreadable, "{content}");
            assert_eq!(
                fs::read_to_string(dir.0.join(FILE_NAME)).unwrap(),
                content,
                "the file stays as it is"
            );
        }
    }

    #[test]
    fn stores_only_known_fields() {
        let mut value = serde_json::to_value(history(1)).unwrap();
        value["states"][0]["places"][0]["rawValue"] = "secret".into();
        let parsed: History = serde_json::from_value(value).unwrap();
        assert_eq!(parsed, history(1));
    }

    #[cfg(unix)]
    #[test]
    fn only_the_user_can_read_the_file() {
        use std::os::unix::fs::PermissionsExt;
        let dir = TempDir::new("mode");
        save(&dir.0, history(1)).unwrap();
        let mode = fs::metadata(dir.0.join(FILE_NAME))
            .unwrap()
            .permissions()
            .mode();
        assert_eq!(mode & 0o777, 0o600);
    }

    #[test]
    fn reports_a_failed_write() {
        let dir = TempDir::new("blocked");
        fs::write(&dir.0, "a file instead of the directory").unwrap();
        let error = save(&dir.0, history(1)).unwrap_err();
        assert_eq!(error.kind, ErrorKind::HistoryNotWritten);
        fs::remove_file(&dir.0).unwrap();
    }
}
