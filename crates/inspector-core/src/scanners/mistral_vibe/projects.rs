//! Working folders: trust decisions (`trusted_folders.toml`), projects of
//! the app (`local_projects.toml`) and the project configuration in them.

use serde_json::Value;

use super::tools::{Access, Policy};
use super::{Layer, Level, Scan, View, file, unexpected_type};
use crate::analysis::path::TargetPath;
use crate::analysis::resolve::resolve_path;
use crate::model::{
    AccessKind, Confidence, Diagnostic, DiagnosticCode, DiagnosticLevel, Finding, FindingScope,
    FindingSource, FindingStatus, FindingTarget, Message, PatternKind, RuleEffect,
    SourceDocumentation,
};
use crate::read;

/// Upper bound for the folders taken from one list.
const MAX_FOLDERS: usize = 1_000;

pub(crate) struct Project {
    pub path: TargetPath,
    /// Listed as trusted, not just known.
    listed: bool,
    source: FindingSource,
}

/// Folders with a trust decision; `true` for trusted.
pub(crate) type Decisions = Vec<(TargetPath, bool)>;

pub(crate) fn discover(scan: &mut Scan) -> (Vec<Project>, Decisions) {
    let mut projects: Vec<Project> = Vec::new();
    let mut add = |path: TargetPath, listed: bool, source: FindingSource| {
        if !projects.iter().any(|p| p.path.same_path(&path)) {
            projects.push(Project {
                path,
                listed,
                source,
            });
        }
    };

    let trust_file = scan.locations.in_vibe_home("trusted_folders.toml");
    let trust = scan.read_toml(&trust_file).unwrap_or(Value::Null);
    let mut decisions = Decisions::new();
    for (key, trusted) in [("trusted", true), ("untrusted", false)] {
        let pointer = format!("/{key}");
        let Some(list) = trust.get(key) else { continue };
        let folders = scan.strings(list, &trust_file, &pointer);
        for (i, raw) in folders.iter().take(MAX_FOLDERS).enumerate() {
            let Some(path) = absolute(scan, raw) else {
                continue;
            };
            let source = scan
                .source(
                    "trusted-folders",
                    SourceDocumentation::Documented,
                    &trust_file,
                    &format!("{pointer}/{i}"),
                )
                .raw_value(raw);
            decisions.push((path.clone(), trusted));
            add(path, trusted, source);
        }
    }

    let projects_file = scan.locations.in_vibe_home("local_projects.toml");
    let state = scan.read_toml(&projects_file).unwrap_or(Value::Null);
    let entries = state.get("projects").and_then(Value::as_array);
    for (i, entry) in entries.into_iter().flatten().take(MAX_FOLDERS).enumerate() {
        let pointer = format!("/projects/{i}/root_paths");
        let Some(roots) = entry.get("root_paths") else {
            continue;
        };
        for (j, raw) in scan
            .strings(roots, &projects_file, &pointer)
            .iter()
            .enumerate()
        {
            let Some(path) = absolute(scan, raw) else {
                continue;
            };
            let source = scan
                .source(
                    "local-projects",
                    SourceDocumentation::Heuristic,
                    &projects_file,
                    &format!("{pointer}/{j}"),
                )
                .raw_value(raw);
            add(path, false, source);
        }
    }

    if let Some(current) = scan
        .context
        .current_dir
        .as_ref()
        .and_then(|dir| absolute(scan, &dir.to_string_lossy()))
    {
        add(current, false, scan.derived_source());
    }
    (projects, decisions)
}

fn absolute(scan: &Scan, raw: &str) -> Option<TargetPath> {
    resolve_path(raw, &scan.locations.home, None).ok()
}

/// The decision for the closest folder at or above `path`.
fn trusted(decisions: &[(TargetPath, bool)], path: &TargetPath) -> bool {
    decisions
        .iter()
        .filter(|(folder, _)| path.starts_with(folder))
        .max_by_key(|(folder, trusted)| (folder.components().len(), *trusted))
        .is_some_and(|(_, trusted)| *trusted)
}

/// The closest `.vibe/config.toml` at or above each project, up to the folder
/// that holds Vibe's own `.vibe`. The trust decision for the folder of the file
/// counts, not the one for the project.
pub(crate) fn read_layers(
    scan: &mut Scan,
    projects: &[Project],
    decisions: &Decisions,
) -> Vec<Layer> {
    let stop = scan.locations.vibe_home.parent();
    let mut layers = Vec::new();
    for (index, project) in projects.iter().enumerate() {
        let mut dir = Some(project.path.clone());
        while let Some(current) = dir {
            if stop.as_ref().is_some_and(|stop| current.same_path(stop)) {
                break;
            }
            let path = file(&file(&current, ".vibe"), "config.toml");
            if !read::exists(scan.context, &path.to_string()) {
                dir = current.parent();
                continue;
            }
            if trusted(decisions, &current) {
                if let Some(value) = scan.read_toml(&path) {
                    layers.push(Layer {
                        level: Level::Project,
                        path,
                        value,
                        project: Some(index),
                    });
                }
            } else {
                scan.diagnostic(
                    Diagnostic::new(
                        DiagnosticLevel::Info,
                        DiagnosticCode::IgnoredSetting,
                        Message::new("diagnostic.mistralVibe.untrustedProjectConfig")
                            .arg("path", &path),
                    )
                    .file(path.to_path_buf()),
                );
            }
            break;
        }
    }
    layers
}

/// What Vibe's file tools may do in the folder. Reading and writing with
/// different prompts are two findings.
pub(crate) fn finding(scan: &mut Scan, project: &Project, view: &View, policy: &Policy) {
    let read = policy.level(view, "read_file");
    let write = policy
        .level(view, "write_file")
        .max(policy.level(view, "edit"));
    let entries: Vec<(AccessKind, Access)> = if read == write {
        vec![(AccessKind::ReadWrite, read)]
    } else {
        vec![(AccessKind::Read, read), (AccessKind::Write, write)]
    };
    for (kind, access) in entries {
        let effect = match access {
            Access::None => continue,
            Access::Ask => RuleEffect::Ask,
            Access::Classified | Access::Allow => RuleEffect::Allow,
        };
        let kind_name = match kind {
            AccessKind::Read => "read",
            AccessKind::Write => "write",
            _ => "readWrite",
        };
        let explanation = match access {
            Access::Classified => "finding.mistralVibe.folder.classified".to_string(),
            Access::Ask => format!("finding.mistralVibe.folder.{kind_name}.ask"),
            _ => format!("finding.mistralVibe.folder.{kind_name}"),
        };
        let (status, confidence, scope) = if project.listed {
            (
                FindingStatus::Configured,
                Confidence::High,
                FindingScope::User,
            )
        } else {
            (
                FindingStatus::Observed,
                Confidence::Medium,
                FindingScope::Project,
            )
        };
        let finding = Finding::builder(
            &scan.meta,
            scope,
            FindingTarget::path(
                project.path.to_string(),
                PatternKind::Directory,
                project.path.to_path_buf(),
            ),
            project.source.clone(),
        )
        .effect(effect)
        .access(kind)
        .status(status)
        .confidence(confidence)
        .explanation(Message::new(&explanation).arg("policy", policy.label()))
        .build();
        scan.finding(finding);
    }
}

/// Reports a value that is not a table where one is expected.
pub(crate) fn expect_table(scan: &mut Scan, layer: &Layer, pointer: &str) {
    if layer.value.pointer(pointer).is_some_and(|v| !v.is_object()) {
        scan.diagnostic(unexpected_type(&layer.path, pointer, "a table"));
    }
}
