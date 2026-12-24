//! MCP servers (specification, section 7).
//!
//! Vibe starts stdio servers as plain child processes with the user's rights.
//! Only `name`, `transport`, `command`, `args`, `cwd` and `disabled` are read:
//! `env`, `headers`, `url`, `auth` and key names are never touched.

use std::collections::BTreeMap;

use serde_json::Value;

use super::{Layer, Level, Scan, View, unexpected_type};
use crate::analysis::resolve::resolve_path;
use crate::model::{
    AccessKind, Confidence, Diagnostic, DiagnosticCode, DiagnosticLevel, Finding, FindingStatus,
    FindingSubject, FindingTarget, Message, PatternKind, RuleEffect, SummaryEntry,
};
use crate::redact::{REDACTED, redact_args};
use crate::scanners::claude_code::mcp::{FILESYSTEM_SERVER, is_path_like, truncate};

#[derive(Default)]
struct Counts {
    local: usize,
    remote: usize,
}

struct Server<'a> {
    name: String,
    value: &'a Value,
    pointer: String,
}

pub(crate) fn evaluate(scan: &mut Scan, layers: &[Layer]) {
    let mut counts = Counts::default();
    // Highest layer first: the first definition of a name wins as a whole.
    let mut global: BTreeMap<String, Level> = BTreeMap::new();
    let view = View::global(layers);
    let global_on = view.get_bool("/enable_mcp") != Some(false);
    for layer in &view.layers {
        for server in servers(scan, layer) {
            if global.contains_key(&server.name) {
                continue;
            }
            global.insert(server.name.clone(), layer.level);
            if global_on {
                evaluate_server(scan, layer, None, &server, &mut counts);
            }
        }
    }
    for layer in layers {
        let Some(index) = layer.project else { continue };
        let on = layers
            .iter()
            .filter(|l| l.project.is_none_or(|p| p == index))
            .find_map(|l| l.value.get("enable_mcp"))
            .and_then(Value::as_bool)
            != Some(false);
        // Relative paths belong to the folder that holds `.vibe`.
        let folder = layer.path.parent().and_then(|dir| dir.parent());
        for server in servers(scan, layer) {
            let other = global.get(&server.name);
            if other.is_some() {
                scan.diagnostic(
                    Diagnostic::new(
                        DiagnosticLevel::Info,
                        DiagnosticCode::Other,
                        Message::new("diagnostic.mcpServerShadowed").arg("server", &server.name),
                    )
                    .file(layer.path.to_path_buf())
                    .pointer(&server.pointer),
                );
            }
            if on && other != Some(&Level::Managed) {
                evaluate_server(scan, layer, folder.as_ref(), &server, &mut counts);
            }
        }
    }
    for (key, count) in [
        ("localMcpServers", counts.local),
        ("remoteMcpServers", counts.remote),
    ] {
        let value = if count == 0 {
            Message::new("value.none")
        } else {
            Message::raw(count)
        };
        scan.out.summary.push(SummaryEntry::new(
            key,
            Message::new(&format!("summary.{key}")),
            value,
        ));
    }
}

fn servers<'a>(scan: &mut Scan, layer: &'a Layer) -> Vec<Server<'a>> {
    let Some(value) = layer.value.get("mcp_servers") else {
        return Vec::new();
    };
    let Some(entries) = value.as_array() else {
        scan.diagnostic(unexpected_type(
            &layer.path,
            "/mcp_servers",
            "an array of tables",
        ));
        return Vec::new();
    };
    let mut servers = Vec::new();
    for (i, value) in entries.iter().enumerate() {
        let pointer = format!("/mcp_servers/{i}");
        match value.get("name").and_then(Value::as_str) {
            Some(name) => servers.push(Server {
                name: normalize_name(name),
                value,
                pointer,
            }),
            None => scan.diagnostic(unexpected_type(
                &layer.path,
                &format!("{pointer}/name"),
                "a string",
            )),
        }
    }
    servers
}

fn evaluate_server(
    scan: &mut Scan,
    layer: &Layer,
    folder: Option<&crate::analysis::path::TargetPath>,
    server: &Server,
    counts: &mut Counts,
) {
    let Server {
        name,
        value,
        pointer,
    } = server;
    if value.get("disabled").and_then(Value::as_bool) == Some(true) {
        scan.diagnostic(
            Diagnostic::new(
                DiagnosticLevel::Info,
                DiagnosticCode::Other,
                Message::new("diagnostic.mcpServerDisabled").arg("server", name),
            )
            .file(layer.path.to_path_buf())
            .pointer(pointer),
        );
        return;
    }
    if value
        .get("transport")
        .and_then(Value::as_str)
        .is_some_and(|transport| transport != "stdio")
    {
        counts.remote += 1;
        return;
    }
    // Position in the file of every word; words of a command line share one.
    let mut words: Vec<(String, String)> = Vec::new();
    let command_pointer = format!("{pointer}/command");
    match value.get("command") {
        Some(Value::String(line)) => words.extend(
            split_command(line)
                .into_iter()
                .map(|word| (word, command_pointer.clone())),
        ),
        Some(list @ Value::Array(_)) => words.extend(
            scan.strings(list, &layer.path, &command_pointer)
                .into_iter()
                .enumerate()
                .map(|(i, word)| (word, format!("{command_pointer}/{i}"))),
        ),
        _ => {}
    }
    if words.is_empty() {
        scan.diagnostic(unexpected_type(
            &layer.path,
            &command_pointer,
            "a string or an array of strings",
        ));
        return;
    }
    if let Some(args) = value.get("args") {
        let args_pointer = format!("{pointer}/args");
        words.extend(
            scan.strings(args, &layer.path, &args_pointer)
                .into_iter()
                .enumerate()
                .map(|(i, word)| (word, format!("{args_pointer}/{i}"))),
        );
    }
    counts.local += 1;

    let plain: Vec<String> = words.iter().map(|(word, _)| word.clone()).collect();
    let shown = redact_args(&plain);
    let display = truncate(&shown.join(" "));
    let filesystem_server = plain.iter().any(|word| word.contains(FILESYSTEM_SERVER));
    let subject = FindingSubject::McpServer { name: name.clone() };
    let scope = layer.level.scope();

    let finding = Finding::builder(
        &scan.meta,
        scope,
        FindingTarget::unresolved(&display, PatternKind::Everything),
        scan.layer_source(layer, pointer).raw_value(&display),
    )
    .subject(subject.clone())
    .effect(RuleEffect::Allow)
    .access(AccessKind::ReadWrite)
    .status(FindingStatus::Potential)
    .confidence(Confidence::High)
    .explanation(
        Message::new("finding.mistralVibe.mcpServer")
            .arg("server", name)
            .arg("command", &display),
    )
    .build();
    scan.finding(finding);

    let home = scan.locations.home.clone();
    let cwd = value
        .get("cwd")
        .and_then(Value::as_str)
        .and_then(|cwd| resolve_path(cwd, &home, folder).ok())
        .or_else(|| folder.cloned());
    for (i, (arg, arg_pointer)) in words.iter().enumerate().skip(1) {
        if shown[i] == REDACTED || !is_path_like(arg) {
            continue;
        }
        let Ok(path) = resolve_path(arg, &home, cwd.as_ref()) else {
            continue;
        };
        let (kind, access, confidence, explanation) = if filesystem_server {
            (
                PatternKind::Directory,
                AccessKind::ReadWrite,
                Confidence::High,
                "finding.mcpFilesystemPath",
            )
        } else {
            (
                PatternKind::ExactPath,
                AccessKind::Unknown,
                Confidence::Medium,
                "finding.mcpPathArgument",
            )
        };
        let finding = Finding::builder(
            &scan.meta,
            scope,
            FindingTarget::path(arg, kind, path.to_path_buf()),
            scan.layer_source(layer, arg_pointer).raw_value(arg),
        )
        .subject(subject.clone())
        .effect(RuleEffect::Allow)
        .access(access)
        .status(FindingStatus::Configured)
        .confidence(confidence)
        .explanation(Message::new(explanation).arg("server", name))
        .build();
        scan.finding(finding);
    }
}

/// Vibe compares and shows names in this form.
fn normalize_name(name: &str) -> String {
    let allowed = |c: char| c.is_ascii_alphanumeric() || c == '_' || c == '-';
    name.replace(|c| !allowed(c), "_")
        .trim_matches(['_', '-'])
        .chars()
        .take(256)
        .collect()
}

/// Splits a command line at spaces outside quotes. Backslashes stay as they
/// are, so that Windows paths survive.
fn split_command(line: &str) -> Vec<String> {
    let mut words = Vec::new();
    let mut word: Option<String> = None;
    let mut quote = None;
    for c in line.chars() {
        match quote {
            Some(open) if c == open => quote = None,
            Some(_) => word.get_or_insert_default().push(c),
            None if c == '"' || c == '\'' => {
                quote = Some(c);
                word.get_or_insert_default();
            }
            None if c.is_whitespace() => words.extend(word.take()),
            None => word.get_or_insert_default().push(c),
        }
    }
    words.extend(word);
    words
}

#[cfg(test)]
mod tests {
    use super::{normalize_name, split_command};

    #[test]
    fn normalizes_names() {
        assert_eq!(normalize_name("my server!"), "my_server");
    }

    #[test]
    fn splits_command_lines() {
        assert_eq!(
            split_command(r#"npx  -y "@scope/server" '/a b/c' """#),
            ["npx", "-y", "@scope/server", "/a b/c", ""]
        );
        assert_eq!(
            split_command(r"C:\bin\x.exe D:\data"),
            [r"C:\bin\x.exe", r"D:\data"]
        );
        assert!(split_command("  ").is_empty());
    }
}
