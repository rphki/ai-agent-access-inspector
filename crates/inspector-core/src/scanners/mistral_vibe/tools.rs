//! Approval policy, tool permissions, path rules of the file tools, shell
//! commands and the sandbox (specification, sections 4 to 6).

use serde_json::Value;

use super::projects::expect_table;
use super::{Layer, Level, Scan, View, unexpected_type};
use crate::analysis::path::TargetPath;
use crate::analysis::resolve::resolve_path;
use crate::model::{
    AccessKind, Confidence, Diagnostic, DiagnosticCode, DiagnosticLevel, Finding, FindingScope,
    FindingSource, FindingStatus, FindingTarget, IneffectiveReason, Message, PatternKind,
    RuleEffect, Severity, SourceDocumentation, Warning, WarningKind,
};
use crate::platform::OperatingSystem;
use crate::read;

const ASK: &str = "ask";
const ACCEPT_EDITS: &str = "accept-edits";
const SMART_APPROVE: &str = "smart-approve";
const AUTO_APPROVE: &str = "auto-approve";
const POLICIES: &[&str] = &[ASK, ACCEPT_EDITS, SMART_APPROVE, AUTO_APPROVE];

const FILE_TOOLS: &[(&str, AccessKind)] = &[
    ("read_file", AccessKind::Read),
    ("write_file", AccessKind::Write),
    ("edit", AccessKind::Write),
];
const EDIT_TOOLS: &[&str] = &["write_file", "edit"];

/// The documented shell tool on Windows is `windows_shell`; Vibe 3.2.9 calls
/// its tools `powershell` and `git_bash`. The shell counts while one is left.
const WINDOWS_SHELLS: &[&str] = &["windows_shell", "powershell", "git_bash", "bash"];

/// The `sensitive_patterns` of the file tools without a setting of their own.
const DEFAULT_SENSITIVE: &[&str] = &[
    "**/.env",
    "**/.env.*",
    "**/.env~",
    "**/.envrc",
    "**/.envrc.*",
    "**/.envrc~",
];

/// The built-in agent that `enabled_agents` can name; custom agents are not
/// discovered.
const DEFAULT_AGENT: &str = "default";

/// How a tool may be used, from least to most.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) enum Access {
    None,
    Ask,
    /// A model decides which calls run without asking (`smart-approve`).
    Classified,
    Allow,
}

/// The effective approval policy in one view.
pub(crate) struct Policy {
    name: String,
    /// Every tool call runs without asking and without any rule.
    bypass: bool,
    /// The policy that `enabled_agents` or `disabled_agents` leaves out.
    excluded: Option<String>,
}

impl Policy {
    pub fn of(view: &View) -> Self {
        let configured = policy_setting(view)
            .map(|(_, _, name)| name)
            .filter(|name| POLICIES.contains(name))
            .unwrap_or(ACCEPT_EDITS);
        let auto = view.get_bool("/enable_auto_approve") != Some(false);
        let available = |name: &str| (auto || name != AUTO_APPROVE) && policy_listed(view, name);
        // Which policy replaces an unavailable one is not documented; the
        // one that asks least is assumed, `auto-approve` only if it is alone.
        let name = if available(configured) {
            configured
        } else {
            [ACCEPT_EDITS, SMART_APPROVE, ASK, AUTO_APPROVE]
                .into_iter()
                .find(|name| available(name))
                .unwrap_or(ACCEPT_EDITS)
        };
        let bypass = auto
            && (name == AUTO_APPROVE || view.get_bool("/bypass_tool_permissions") == Some(true));
        Self {
            name: name.into(),
            bypass,
            excluded: (!policy_listed(view, configured)).then(|| configured.into()),
        }
    }

    pub fn label(&self) -> &str {
        if self.bypass {
            AUTO_APPROVE
        } else {
            &self.name
        }
    }

    /// How `tool` may be used inside the working folder.
    pub fn level(&self, view: &View, tool: &str) -> Access {
        if !available(view, tool) {
            return Access::None;
        }
        if self.bypass {
            return Access::Allow;
        }
        let configured = permission(view, tool);
        // The policy outranks everything but the managed configuration.
        let managed = configured
            .as_ref()
            .is_some_and(|(layer, _)| layer.level == Level::Managed);
        if self.name == ACCEPT_EDITS && EDIT_TOOLS.contains(&tool) && !managed {
            return Access::Allow;
        }
        let default = if tool == "read_file" { "always" } else { "ask" };
        match configured.map_or(default, |(_, value)| value) {
            "always" => Access::Allow,
            "never" => Access::None,
            _ => self.ask(),
        }
    }

    /// What a call that needs approval turns into.
    fn ask(&self) -> Access {
        if self.name == SMART_APPROVE {
            Access::Classified
        } else {
            Access::Ask
        }
    }
}

/// The layer, pointer and name of the configured policy. A `default_agent`
/// that names a policy counts as the policy of its layer.
fn policy_setting<'a>(view: &View<'a>) -> Option<(&'a Layer, &'static str, &'a str)> {
    let own = view.layers.iter().find_map(|layer| {
        let value = |key: &str| layer.value.get(key).and_then(Value::as_str);
        if let Some(name) = value("default_approval_policy") {
            return Some((*layer, "/default_approval_policy", name));
        }
        value("default_agent")
            .filter(|name| POLICIES.contains(name))
            .map(|name| (*layer, "/default_agent", name))
    });
    // The former agent `plan` starts on the policy `ask`.
    own.or_else(|| {
        view.get_str("/default_agent")
            .filter(|(_, name)| *name == "plan")
            .map(|(layer, _)| (layer, "/default_agent", ASK))
    })
}

/// The entries of an array of name patterns.
fn patterns(value: Option<&Value>) -> impl Iterator<Item = &str> {
    value
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .map(str::trim)
}

/// Whether `enabled_agents` and `disabled_agents` leave the approval policy
/// available. Lists of the managed configuration apply on top of the others.
/// Where the documentation does not say how files combine, the reading that
/// leaves more policies is used: enabled entries add up, and only the highest
/// `disabled_agents` counts.
fn policy_listed(view: &View, name: &str) -> bool {
    let (managed, own): (Vec<&Layer>, Vec<&Layer>) = view
        .layers
        .iter()
        .partition(|layer| layer.level == Level::Managed);
    [(managed, true), (own, false)]
        .into_iter()
        .all(|(layers, managed)| {
            let enabled: Vec<&str> = layers
                .iter()
                .flat_map(|layer| patterns(layer.value.get("enabled_agents")))
                .collect();
            if !enabled.is_empty() {
                return admits(&enabled, name, managed);
            }
            let disabled = layers.iter().find_map(|l| l.value.get("disabled_agents"));
            !patterns(disabled).any(|pattern| name_matches(pattern, name))
        })
}

/// Whether a non-empty `enabled_agents` list admits the policy.
fn admits(enabled: &[&str], name: &str, managed: bool) -> bool {
    let matches = |name: &str| enabled.iter().any(|pattern| name_matches(pattern, name));
    // Regular expressions are not evaluated, so they may admit anything.
    if enabled.iter().any(|pattern| pattern.starts_with("re:")) {
        return true;
    }
    if POLICIES.iter().any(|policy| matches(policy)) {
        return matches(name);
    }
    // A list of agents only allows `ask`. One that names nothing known
    // changes nothing, unless an administrator set it.
    (!managed && !matches(DEFAULT_AGENT)) || name == ASK
}

fn permission<'a>(view: &View<'a>, tool: &str) -> Option<(&'a Layer, &'a str)> {
    view.get_str(&format!("/tools/{tool}/permission"))
}

/// Whether `enabled_tools` and `disabled_tools` leave the tool on.
fn available(view: &View, tool: &str) -> bool {
    let matches = |value: &Value| patterns(Some(value)).any(|pattern| name_matches(pattern, tool));
    let enabled = view
        .get("/enabled_tools")
        .map(|(_, value)| value)
        .filter(|value| value.as_array().is_some_and(|list| !list.is_empty()))
        .is_none_or(matches);
    enabled
        && !view
            .layers
            .iter()
            .filter_map(|layer| layer.value.get("disabled_tools"))
            .any(matches)
}

/// `*` and `?` as in Vibe; regular expressions (`re:`) are not evaluated and
/// reported by [`check`].
fn name_matches(pattern: &str, name: &str) -> bool {
    fn matches(pattern: &[u8], name: &[u8]) -> bool {
        match (pattern.first(), name.first()) {
            (None, None) => true,
            (Some(b'*'), _) => {
                matches(&pattern[1..], name) || (!name.is_empty() && matches(pattern, &name[1..]))
            }
            (Some(b'?'), Some(_)) => matches(&pattern[1..], &name[1..]),
            (Some(p), Some(n)) => p.eq_ignore_ascii_case(n) && matches(&pattern[1..], &name[1..]),
            _ => false,
        }
    }
    // Longer patterns cannot name a built-in tool; this also bounds the recursion.
    pattern.len() <= 64 && matches(pattern.as_bytes(), name.as_bytes())
}

/// Diagnostics for values that cannot be evaluated or have no effect.
pub(crate) fn check(scan: &mut Scan, view: &View) {
    for layer in &view.layers {
        for (key, expected) in [
            ("default_approval_policy", "a string"),
            ("default_agent", "a string"),
            ("outside_workdir", "a string"),
            ("enabled_tools", "an array of strings"),
            ("disabled_tools", "an array of strings"),
            ("enabled_agents", "an array of strings"),
            ("disabled_agents", "an array of strings"),
            ("enable_auto_approve", "true or false"),
            ("bypass_tool_permissions", "true or false"),
            ("experimental_enable_sandbox", "true or false"),
        ] {
            let valid = layer.value.get(key).is_none_or(|value| match expected {
                "a string" => value.is_string(),
                "true or false" => value.is_boolean(),
                _ => value.is_array(),
            });
            if !valid {
                scan.diagnostic(unexpected_type(&layer.path, &format!("/{key}"), expected));
            }
        }
        expect_table(scan, layer, "/tools");
        for key in [
            "enabled_tools",
            "disabled_tools",
            "enabled_agents",
            "disabled_agents",
        ] {
            let patterns = layer.value.get(key).and_then(Value::as_array);
            for (i, pattern) in patterns.into_iter().flatten().enumerate() {
                if let Some(pattern) = pattern.as_str().filter(|p| p.trim().starts_with("re:")) {
                    scan.diagnostic(
                        Diagnostic::new(
                            DiagnosticLevel::Warning,
                            DiagnosticCode::UnparsableRule,
                            Message::new("diagnostic.unparsableRule").arg("rule", pattern),
                        )
                        .file(layer.path.to_path_buf())
                        .pointer(format!("/{key}/{i}")),
                    );
                }
            }
        }
    }

    if let Some((layer, pointer, name)) = policy_setting(view)
        && !POLICIES.contains(&name)
    {
        scan.diagnostic(
            Diagnostic::new(
                DiagnosticLevel::Warning,
                DiagnosticCode::UnknownKey,
                Message::new("diagnostic.mistralVibe.unknownPolicy").arg("policy", name),
            )
            .file(layer.path.to_path_buf())
            .pointer(pointer),
        );
    }
    if let Some((layer, agent)) = view.get_str("/default_agent")
        && !POLICIES.contains(&agent)
        && !["default", "plan"].contains(&agent)
    {
        scan.diagnostic(
            Diagnostic::new(
                DiagnosticLevel::Info,
                DiagnosticCode::UnevaluatedSource,
                Message::new("diagnostic.mistralVibe.customAgent").arg("agent", agent),
            )
            .file(layer.path.to_path_buf())
            .pointer("/default_agent"),
        );
    }

    let policy = Policy::of(view);
    if let Some(excluded) = &policy.excluded {
        let lists = view.layers.iter().find_map(|layer| {
            ["/enabled_agents", "/disabled_agents"]
                .into_iter()
                .find(|pointer| layer.value.pointer(pointer).is_some())
                .map(|pointer| (*layer, pointer))
        });
        if let Some((layer, pointer)) = lists {
            scan.diagnostic(
                Diagnostic::new(
                    DiagnosticLevel::Warning,
                    DiagnosticCode::IgnoredSetting,
                    Message::new("diagnostic.mistralVibe.policyExcluded")
                        .arg("policy", excluded)
                        .arg("assumed", policy.label()),
                )
                .file(layer.path.to_path_buf())
                .pointer(pointer),
            );
        }
    }
    for tool in EDIT_TOOLS {
        if let Some((layer, value @ ("ask" | "never"))) = permission(view, tool)
            && available(view, tool)
            && policy.level(view, tool) == Access::Allow
        {
            let pointer = format!("/tools/{tool}/permission");
            scan.diagnostic(
                Diagnostic::new(
                    DiagnosticLevel::Warning,
                    DiagnosticCode::IgnoredSetting,
                    Message::new("diagnostic.mistralVibe.permissionOverridden")
                        .arg("key", format!("tools.{tool}.permission"))
                        .arg("value", value)
                        .arg("policy", policy.label()),
                )
                .file(layer.path.to_path_buf())
                .pointer(pointer),
            );
        }
    }
}

// --- Path rules -----------------------------------------------------------------

struct Rule<'a> {
    layer: &'a Layer,
    pointer: String,
    raw: String,
}

fn rules_in<'a>(scan: &mut Scan, layer: &'a Layer, tool: &str, key: &str) -> Vec<Rule<'a>> {
    let pointer = format!("/tools/{tool}/{key}");
    let Some(value) = layer.value.pointer(&pointer) else {
        return Vec::new();
    };
    scan.strings(value, &layer.path, &pointer)
        .into_iter()
        .enumerate()
        .filter(|(_, raw)| !raw.is_empty())
        .map(|(i, raw)| Rule {
            layer,
            pointer: format!("{pointer}/{i}"),
            raw,
        })
        .collect()
}

/// `allowlist` is replaced by a higher layer, `allowlist_extra` adds to it.
fn allow_rules<'a>(scan: &mut Scan, view: &View<'a>, tool: &str) -> Vec<Rule<'a>> {
    let mut rules = Vec::new();
    for layer in &view.layers {
        rules.extend(rules_in(scan, layer, tool, "allowlist_extra"));
        let own = rules_in(scan, layer, tool, "allowlist");
        rules.extend(own);
        if layer
            .value
            .pointer(&format!("/tools/{tool}/allowlist"))
            .is_some()
        {
            break;
        }
    }
    rules
}

fn deny_rules<'a>(scan: &mut Scan, view: &View<'a>, tool: &str) -> Vec<Rule<'a>> {
    let pointer = format!("/tools/{tool}/denylist");
    match view.get(&pointer) {
        Some((layer, _)) => rules_in(scan, layer, tool, "denylist"),
        None => Vec::new(),
    }
}

/// `allowlist` and `denylist` of the file tools. In a project's view only the
/// rules of the project's own file are new.
pub(crate) fn path_rules(scan: &mut Scan, view: &View, policy: &Policy) {
    let in_project = view.folder.is_some();
    for (tool, access) in FILE_TOOLS {
        if !available(view, tool) {
            continue;
        }
        for rule in allow_rules(scan, view, tool) {
            if !in_project || rule.layer.project.is_some() {
                path_rule(scan, tool, *access, &rule, RuleEffect::Allow, policy);
            }
        }
        let denied = deny_rules(scan, view, tool);
        if in_project {
            report_replaced_list(scan, view, tool, "denylist");
            report_replaced_list(scan, view, tool, "sensitive_patterns");
        }
        // Another tool that writes as well makes a deny rule pointless.
        let other = EDIT_TOOLS
            .iter()
            .find(|other| *access == AccessKind::Write && *other != tool)
            .filter(|other| policy.level(view, other) != Access::None);
        let other_denied: Option<(&str, Vec<String>)> = other.map(|other| {
            let raws = deny_rules(scan, view, other).into_iter().map(|r| r.raw);
            (*other, raws.collect())
        });
        for rule in denied {
            if in_project && rule.layer.project.is_none() {
                continue;
            }
            match &other_denied {
                Some((other, raws)) if !policy.bypass && !raws.contains(&rule.raw) => {
                    scan.diagnostic(
                        Diagnostic::new(
                            DiagnosticLevel::Warning,
                            DiagnosticCode::IneffectiveRule,
                            Message::new("diagnostic.mistralVibe.partialDeny")
                                .arg("rule", &rule.raw)
                                .arg("tool", tool)
                                .arg("other", other),
                        )
                        .file(rule.layer.path.to_path_buf())
                        .pointer(&rule.pointer),
                    );
                }
                _ => path_rule(scan, tool, *access, &rule, RuleEffect::Deny, policy),
            }
        }
        // A prompt of one write tool protects nothing while the other one
        // changes the files without asking.
        let unasked = other.filter(|other| policy.level(view, other) == Access::Allow);
        let other_asks: Option<(&str, Vec<String>)> = unasked.map(|other| {
            let raws = sensitive_rules(scan, view, other)
                .into_iter()
                .map(|r| r.raw);
            (*other, raws.collect())
        });
        for rule in sensitive_rules(scan, view, tool) {
            if in_project && rule.layer.project.is_none() {
                continue;
            }
            match &other_asks {
                Some((other, raws)) if !policy.bypass && !raws.contains(&rule.raw) => {
                    scan.diagnostic(
                        Diagnostic::new(
                            DiagnosticLevel::Warning,
                            DiagnosticCode::IneffectiveRule,
                            Message::new("diagnostic.mistralVibe.partialAsk")
                                .arg("rule", &rule.raw)
                                .arg("tool", tool)
                                .arg("other", other),
                        )
                        .file(rule.layer.path.to_path_buf())
                        .pointer(&rule.pointer),
                    );
                }
                _ => path_rule(scan, tool, *access, &rule, RuleEffect::Ask, policy),
            }
        }
    }
}

/// The tool's own `sensitive_patterns`, without the built-in ones.
fn sensitive_rules<'a>(scan: &mut Scan, view: &View<'a>, tool: &str) -> Vec<Rule<'a>> {
    let pointer = format!("/tools/{tool}/sensitive_patterns");
    let Some((layer, _)) = view.get(&pointer) else {
        return Vec::new();
    };
    let mut rules = rules_in(scan, layer, tool, "sensitive_patterns");
    rules.retain(|rule| !DEFAULT_SENSITIVE.contains(&rule.raw.as_str()));
    rules
}

/// A project's list replaces the user's instead of adding to it.
fn report_replaced_list(scan: &mut Scan, view: &View, tool: &str, key: &str) {
    let pointer = format!("/tools/{tool}/{key}");
    let mut lists = view
        .layers
        .iter()
        .filter(|l| l.value.pointer(&pointer).is_some());
    let (Some(top), Some(replaced)) = (lists.next(), lists.next()) else {
        return;
    };
    if top.project.is_some() {
        scan.diagnostic(
            Diagnostic::new(
                DiagnosticLevel::Warning,
                DiagnosticCode::IgnoredSetting,
                Message::new("diagnostic.mistralVibe.denylistReplaced")
                    .arg("key", format!("tools.{tool}.{key}"))
                    .arg("path", &replaced.path),
            )
            .file(top.path.to_path_buf())
            .pointer(pointer),
        );
    }
}

fn path_rule(
    scan: &mut Scan,
    tool: &str,
    access: AccessKind,
    rule: &Rule,
    effect: RuleEffect,
    policy: &Policy,
) {
    let deny = effect == RuleEffect::Deny;
    let pattern = parse_pattern(scan, &rule.raw, deny);
    let target = match &pattern {
        Some((kind, Some(base))) => FindingTarget::path(&rule.raw, *kind, base.to_path_buf()),
        Some((kind, None)) => FindingTarget::unresolved(&rule.raw, *kind),
        None => FindingTarget::unresolved(&rule.raw, PatternKind::Unparsed),
    };
    let kind = if access == AccessKind::Read {
        "read"
    } else {
        "write"
    };
    let suffix = match effect {
        RuleEffect::Deny => "deny",
        RuleEffect::Ask => "ask",
        _ => "allow",
    };
    let explanation = format!("finding.mistralVibe.rule.{kind}.{suffix}");
    let source = scan
        .layer_source(rule.layer, &rule.pointer)
        .raw_value(&rule.raw);
    let mut builder = Finding::builder(&scan.meta, rule.layer.level.scope(), target, source)
        .effect(effect)
        .access(access)
        .status(FindingStatus::Configured)
        .confidence(Confidence::High)
        .explanation(Message::new(&explanation).arg("tool", tool));
    if pattern.is_none() {
        builder = builder.warning(Warning::new(
            WarningKind::NotEffective {
                reason: IneffectiveReason::RuleNeverMatches,
            },
            Severity::Medium,
            Message::new("warning.mistralVibe.patternNeverMatches"),
        ));
    } else if deny && policy.bypass {
        builder = builder.warning(Warning::new(
            WarningKind::NotEffective {
                reason: IneffectiveReason::OverriddenByHigherScope,
            },
            Severity::High,
            Message::new("warning.mistralVibe.denyIgnored"),
        ));
    } else if effect == RuleEffect::Ask && policy.bypass {
        builder = builder.warning(Warning::new(
            WarningKind::NotEffective {
                reason: IneffectiveReason::OverriddenByHigherScope,
            },
            Severity::Medium,
            Message::new("warning.mistralVibe.askIgnored"),
        ));
    }
    scan.finding(builder.build());
}

/// Kind and base folder of a pattern, or `None` if it matches no file.
///
/// Vibe compares patterns with the full absolute path and does not expand
/// `~`. In a deny pattern `*` also matches `/`, in an allow pattern it stays
/// within one level, `**` included.
fn parse_pattern(scan: &Scan, raw: &str, deny: bool) -> Option<(PatternKind, Option<TargetPath>)> {
    let os = scan.os();
    let absolute = |path: &str| {
        TargetPath::parse(os, path)
            .ok()
            .filter(TargetPath::is_absolute)
    };
    // Written by Vibe for "always allow": `vibe-path:<scope>:<path>`.
    if let Some(grant) = raw
        .strip_prefix("vibe-path:")
        .or_else(|| raw.strip_prefix("vibe-path-read:"))
    {
        let (scope, path) = grant.split_once(':').filter(|_| !deny)?;
        let kind = match scope {
            "exact" => PatternKind::ExactPath,
            "directory_recursive" => PatternKind::Directory,
            _ => return None,
        };
        return Some((kind, Some(absolute(path)?)));
    }

    const WILDCARDS: &[char] = &['*', '?', '['];
    if raw.starts_with(WILDCARDS) {
        return Some((PatternKind::Glob, None));
    }
    let windows = os == OperatingSystem::Windows;
    let separator = if windows { '\\' } else { '/' };
    let text = if windows {
        raw.replace('/', "\\")
    } else {
        raw.to_string()
    };
    let Some(wildcard) = text.find(WILDCARDS) else {
        // Without a wildcard only this very path matches: a file, not the
        // contents of a folder.
        let path = absolute(&text)?;
        let is_folder = read::is_dir(scan.context, &path.to_string());
        return (!is_folder).then_some((PatternKind::ExactPath, Some(path)));
    };
    let split = text[..wildcard].rfind(separator)? + 1;
    let base = absolute(&text[..split])?;
    let kind = if deny && matches!(&text[split..], "*" | "**") {
        PatternKind::Directory
    } else {
        PatternKind::Glob
    };
    Some((kind, Some(base)))
}

// --- Whole computer ---------------------------------------------------------------

/// Access that is not limited to the working folder: `auto-approve`, shell
/// commands and file tools after a prompt.
pub(crate) fn computer(scan: &mut Scan, view: &View, policy: &Policy) {
    if policy.bypass {
        auto_approve(scan, view);
        return;
    }
    shell(scan, view, policy);
    outside(scan, view, policy);
}

/// A finding for the whole computer from `setting`, or a derived one if the
/// default applies.
fn everything(
    scan: &Scan,
    setting: Option<(&Layer, String)>,
    raw: &str,
    access: AccessKind,
    level: Access,
    explanation: Message,
) -> crate::model::FindingBuilder {
    let (source, scope): (FindingSource, FindingScope) = match setting {
        Some((layer, pointer)) => (
            scan.layer_source(layer, &pointer).raw_value(raw),
            layer.level.scope(),
        ),
        None => (scan.derived_source(), FindingScope::OperatingSystem),
    };
    Finding::builder(
        &scan.meta,
        scope,
        FindingTarget::unresolved(raw, PatternKind::Everything),
        source,
    )
    .effect(if level == Access::Ask {
        RuleEffect::Ask
    } else {
        RuleEffect::Allow
    })
    .access(access)
    .status(FindingStatus::Potential)
    .confidence(Confidence::High)
    .explanation(explanation)
}

fn auto_approve(scan: &mut Scan, view: &View) {
    let setting = view
        .get("/bypass_tool_permissions")
        .filter(|(_, value)| value.as_bool() == Some(true))
        .map(|(layer, _)| (layer, "/bypass_tool_permissions".to_string()))
        .or_else(|| policy_setting(view).map(|(layer, pointer, _)| (layer, pointer.to_string())));
    let finding = everything(
        scan,
        setting,
        AUTO_APPROVE,
        AccessKind::ReadWrite,
        Access::Allow,
        Message::new("finding.mistralVibe.autoApprove"),
    )
    .status(FindingStatus::Configured)
    .warning(Warning::new(
        WarningKind::DangerousMode,
        Severity::High,
        Message::new("warning.mistralVibe.autoApprove"),
    ))
    .build();
    scan.finding(finding);
}

fn shell(scan: &mut Scan, view: &View, policy: &Policy) {
    let tools: &[&str] = if scan.os() == OperatingSystem::Windows {
        WINDOWS_SHELLS
    } else {
        &["bash"]
    };
    let Some((tool, level)) = tools
        .iter()
        .map(|tool| (*tool, policy.level(view, tool)))
        .rev()
        .max_by_key(|(_, level)| *level)
        .filter(|(_, level)| *level != Access::None)
    else {
        return;
    };
    if scan.os() == OperatingSystem::Windows {
        windows_shell_names(scan, view, policy);
    }
    let sandboxed = sandbox_enabled(view);
    // The sandbox is undocumented: what it runs without asking is added, but
    // what it blocks does not make the shell look safer.
    if sandboxed {
        sandbox(scan, view);
    }
    let setting = match level {
        Access::Classified => {
            policy_setting(view).map(|(layer, pointer, _)| (layer, pointer.to_string()))
        }
        _ => permission(view, tool).map(|(layer, _)| (layer, format!("/tools/{tool}/permission"))),
    };
    let (raw, explanation) = match level {
        Access::Allow => ("shell: always", "finding.mistralVibe.shell.allow"),
        Access::Classified => (
            "shell: smart-approve",
            "finding.mistralVibe.shell.classified",
        ),
        _ => ("shell: ask", "finding.mistralVibe.shell.ask"),
    };
    let mut builder = everything(
        scan,
        setting,
        raw,
        AccessKind::ReadWrite,
        level,
        Message::new(explanation),
    );
    builder = builder.warning(if sandboxed {
        Warning::new(
            WarningKind::UnsandboxedShell,
            Severity::Medium,
            Message::new("warning.mistralVibe.experimentalSandbox"),
        )
    } else {
        Warning::new(
            WarningKind::UnsandboxedShell,
            Severity::High,
            Message::new("warning.unsandboxedShell"),
        )
    });
    if level > Access::Ask {
        builder = builder.warning(Warning::new(
            WarningKind::DangerousMode,
            Severity::Medium,
            Message::new(if level == Access::Allow {
                "warning.mistralVibe.shellWithoutPrompt"
            } else {
                "warning.mistralVibe.smartApprove"
            }),
        ));
    }
    scan.finding(builder.build());
}

/// Turning off the shell under only one of its names may not turn it off.
fn windows_shell_names(scan: &mut Scan, view: &View, policy: &Policy) {
    let off = |tool: &str| policy.level(view, tool) == Access::None;
    let documented = off("windows_shell");
    if documented == (off("powershell") && off("git_bash")) {
        return;
    }
    // Points at the file that names the tool.
    let found = ["windows_shell", "powershell", "git_bash"]
        .into_iter()
        .find_map(|name| {
            view.layers.iter().find_map(|layer| {
                ["/disabled_tools", "/tools"]
                    .into_iter()
                    .find(|pointer| {
                        let value = layer.value.pointer(pointer);
                        value.is_some_and(|value| value.to_string().contains(name))
                    })
                    .map(|pointer| (*layer, pointer))
            })
        });
    if let Some((layer, pointer)) = found {
        scan.diagnostic(
            Diagnostic::new(
                DiagnosticLevel::Warning,
                DiagnosticCode::IgnoredSetting,
                Message::new("diagnostic.mistralVibe.windowsShellNames"),
            )
            .file(layer.path.to_path_buf())
            .pointer(pointer),
        );
    }
}

/// The file tools outside the working folder, unless `outside_workdir` is `deny`.
fn outside(scan: &mut Scan, view: &View, policy: &Policy) {
    let reaches = |tool: &str| {
        let own = view.get_str(&format!("/tools/{tool}/outside_workdir"));
        let setting = own.or_else(|| view.get_str("/outside_workdir"));
        policy.level(view, tool) != Access::None && setting.is_none_or(|(_, value)| value != "deny")
    };
    let read = reaches("read_file");
    let write = EDIT_TOOLS.iter().any(|tool| reaches(tool));
    let access = match (read, write) {
        (true, true) => AccessKind::ReadWrite,
        (true, false) => AccessKind::Read,
        (false, true) => AccessKind::Write,
        (false, false) => return,
    };
    let level = policy.ask();
    let setting = view
        .get("/outside_workdir")
        .map(|(layer, _)| (layer, "/outside_workdir".to_string()));
    let explanation = if level == Access::Classified {
        "finding.mistralVibe.outside.classified"
    } else {
        "finding.mistralVibe.outside.ask"
    };
    let finding = everything(
        scan,
        setting,
        "outside_workdir: ask",
        access,
        level,
        Message::new(explanation),
    )
    .build();
    scan.finding(finding);
}

// --- Sandbox ------------------------------------------------------------------------

/// Experimental; a project cannot set the flag, only the user or a managed file.
pub(crate) fn sandbox_enabled(view: &View) -> bool {
    let flag = view
        .layers
        .iter()
        .filter(|layer| layer.level != Level::Project)
        .find_map(|layer| layer.value.get("experimental_enable_sandbox"))
        .and_then(Value::as_bool);
    flag == Some(true) && view.get_bool("/sandbox/enabled") == Some(true)
}

const SANDBOX_RULES: &str = "/sandbox/filesystem/rules";

fn sandbox(scan: &mut Scan, view: &View) {
    let level = if view.get_bool("/sandbox/auto_allow") == Some(false) {
        Access::Ask
    } else {
        Access::Allow
    };
    let setting = view
        .get("/sandbox/enabled")
        .map(|(layer, _)| (layer, "/sandbox/enabled".to_string()));
    let default = view
        .get_str("/sandbox/filesystem/default")
        .map_or("read", |(_, value)| value);
    let access = match default {
        "blocked" => None,
        "read-write" => Some(AccessKind::ReadWrite),
        _ => Some(AccessKind::Read),
    };
    if let Some(access) = access {
        let finding = everything(
            scan,
            setting,
            &format!("sandbox: {default}"),
            access,
            level,
            Message::new("finding.mistralVibe.sandbox.default").arg("access", default),
        )
        .confidence(Confidence::Medium)
        .build();
        scan.finding(finding);
    }

    let mut decided: Vec<String> = Vec::new();
    for layer in &view.layers {
        expect_table(scan, layer, SANDBOX_RULES);
        let Some(rules) = layer
            .value
            .pointer(SANDBOX_RULES)
            .and_then(Value::as_object)
        else {
            continue;
        };
        for (raw, access) in rules {
            if decided.contains(raw) {
                continue;
            }
            decided.push(raw.clone());
            sandbox_rule(scan, view, layer, raw, access, level);
        }
    }
}

fn sandbox_rule(
    scan: &mut Scan,
    view: &View,
    layer: &Layer,
    raw: &str,
    access: &Value,
    level: Access,
) {
    let pointer = format!("{SANDBOX_RULES}/{}", super::pointer_key(raw));
    let effect = if level == Access::Ask {
        RuleEffect::Ask
    } else {
        RuleEffect::Allow
    };
    let (kind, explanation) = match access.as_str() {
        Some("read") => (AccessKind::Read, "finding.mistralVibe.sandbox.read"),
        Some("read-write") => (
            AccessKind::ReadWrite,
            "finding.mistralVibe.sandbox.readWrite",
        ),
        Some("blocked") => return,
        _ => {
            scan.diagnostic(unexpected_type(
                &layer.path,
                &pointer,
                "read, read-write or blocked",
            ));
            return;
        }
    };
    let home = &scan.locations.home;
    // Relative rules belong to the working folder; only a project's file has
    // a fixed one.
    let base = view.folder.filter(|_| layer.project.is_some());
    let wildcard = raw.find(['*', '?', '[']);
    let target = match wildcard {
        Some(_) => FindingTarget::unresolved(raw, PatternKind::Glob),
        None => match resolve_path(raw, home, base) {
            Ok(path) => FindingTarget::path(raw, PatternKind::Directory, path.to_path_buf()),
            Err(_) => FindingTarget::unresolved(raw, PatternKind::Directory),
        },
    };
    let source = scan
        .source(
            layer.level.config_kind(),
            SourceDocumentation::Heuristic,
            &layer.path,
            &pointer,
        )
        .raw_value(raw);
    let finding = Finding::builder(&scan.meta, layer.level.scope(), target, source)
        .effect(effect)
        .access(kind)
        .status(FindingStatus::Configured)
        .confidence(Confidence::Medium)
        .explanation(Message::new(explanation))
        .build();
    scan.finding(finding);
}
