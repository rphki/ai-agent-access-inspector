//! User-facing texts as message keys with parameters.
//!
//! The core never produces finished sentences for the GUI. A [`Message`]
//! carries a stable key, named parameters and the English text rendered from
//! [`CATALOG`]. The CLI and JSON output use the English text; the GUI
//! translates by key and fills in the parameters.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    /// Stable key, e.g. `warning.missingPath`.
    pub key: String,
    /// Named parameters, e.g. paths. They are never translated.
    pub args: BTreeMap<String, String>,
    /// English text, rendered from the catalog.
    pub text: String,
}

impl Message {
    /// A message without parameters. The key must be in [`CATALOG`].
    pub fn new(key: &str) -> Self {
        debug_assert!(template(key).is_some(), "unknown message key '{key}'");
        let mut message = Self {
            key: key.into(),
            args: BTreeMap::new(),
            text: String::new(),
        };
        message.render();
        message
    }

    /// Adds a named parameter that fills `{name}` in the template.
    pub fn arg(mut self, name: &str, value: impl ToString) -> Self {
        self.args.insert(name.into(), value.to_string());
        self.render();
        self
    }

    /// A technical value that is shown as is, e.g. a mode name or a count.
    pub fn raw(value: impl ToString) -> Self {
        Self::new("value.raw").arg("value", value)
    }

    fn render(&mut self) {
        let template = template(&self.key).unwrap_or(&self.key);
        self.text = fill(template, &self.args);
    }
}

fn template(key: &str) -> Option<&'static str> {
    CATALOG
        .binary_search_by(|(k, _)| (*k).cmp(key))
        .ok()
        .map(|i| CATALOG[i].1)
}

/// Replaces `{name}` with the parameter `name`; unknown placeholders stay.
pub(crate) fn fill(template: &str, args: &BTreeMap<String, String>) -> String {
    let mut text = String::with_capacity(template.len());
    let mut rest = template;
    while let Some(start) = rest.find('{') {
        text.push_str(&rest[..start]);
        let after = &rest[start + 1..];
        match after.find('}').map(|end| (&after[..end], end)) {
            Some((name, end)) if args.contains_key(name) => {
                text.push_str(&args[name]);
                rest = &after[end + 1..];
            }
            _ => {
                text.push('{');
                rest = after;
            }
        }
    }
    text.push_str(rest);
    text
}

/// English texts of all messages, sorted by key. This is the source for the
/// GUI's translation files.
pub const CATALOG: &[(&str, &str)] = &[
    (
        "diagnostic.codex.mcpServerNotAllowed",
        "The MCP server '{server}' does not match the managed allow-list (requirements.toml) and is not evaluated.",
    ),
    (
        "diagnostic.codex.profileCycle",
        "The permission profile {profile} is part of an extends cycle; the chain is cut there.",
    ),
    (
        "diagnostic.codex.profileIgnored",
        "default_permissions is ignored because sandbox_mode is set.",
    ),
    (
        "diagnostic.codex.relativePath",
        "The path {path} must be absolute or start with ~; it was not evaluated.",
    ),
    (
        "diagnostic.codex.sandboxModeIgnored",
        "sandbox_mode is ignored because the managed requirements list the allowed permission profiles.",
    ),
    (
        "diagnostic.codex.unknownAppMode",
        "The ChatGPT app uses the permission mode {mode}, which is not known; it was not evaluated.",
    ),
    (
        "diagnostic.codex.unknownProfile",
        "The permission profile {profile} is not defined.",
    ),
    (
        "diagnostic.codex.untrustedProjectConfig",
        "{path} is ignored: the project is not trusted.",
    ),
    (
        "diagnostic.demoScanner",
        "Demo scanner: all values are examples.",
    ),
    (
        "diagnostic.deprecatedLocation",
        "Claude Code no longer reads {path}; its settings have no effect.",
    ),
    (
        "diagnostic.fileTooLarge",
        "The file is larger than {limit} and was not read.",
    ),
    (
        "diagnostic.ineffectiveRule",
        "The rule {rule} never matches: Claude Code does not evaluate path rules for {tool}. Use Read(...) or Edit(...) instead.",
    ),
    (
        "diagnostic.internalScannerError",
        "Scanner '{scanner}' failed unexpectedly: {reason}",
    ),
    (
        "diagnostic.invalidJson",
        "The file is not valid JSON: {error}",
    ),
    (
        "diagnostic.invalidToml",
        "The file is not valid TOML: {error}",
    ),
    (
        "diagnostic.legacyAllowedTools",
        "~/.claude.json lists allowed tools for {project} in an older format; they are not evaluated.",
    ),
    (
        "diagnostic.managedOnlySetting",
        "{key} only takes effect in managed settings and is ignored here.",
    ),
    (
        "diagnostic.mcpManagedExclusive",
        "managed-mcp.json is present; MCP servers from other levels are not used.",
    ),
    (
        "diagnostic.mcpServerDenied",
        "The MCP server '{server}' is blocked by allowedMcpServers or deniedMcpServers and is not evaluated.",
    ),
    (
        "diagnostic.mcpServerDisabled",
        "The MCP server '{server}' is disabled and is not evaluated.",
    ),
    (
        "diagnostic.mcpServerShadowed",
        "The MCP server '{server}' is defined on several levels; only the definition with the highest priority is evaluated.",
    ),
    (
        "diagnostic.mdmProfileDetected",
        "A managed configuration profile exists ({path}); it is not evaluated.",
    ),
    (
        "diagnostic.mistralVibe.cloudConfig",
        "Mistral Vibe has cached settings from your organization in {path}. They can override everything shown here; they were not evaluated.",
    ),
    (
        "diagnostic.mistralVibe.customAgent",
        "Mistral Vibe starts with the custom agent {agent}. Its own settings were not evaluated.",
    ),
    (
        "diagnostic.mistralVibe.denylistReplaced",
        "{key} of the project replaces the list in {path}; the rules there do not apply in this project.",
    ),
    (
        "diagnostic.mistralVibe.partialAsk",
        "The pattern {rule} makes only the tool {tool} ask. Mistral Vibe can still change these files with {other} without asking.",
    ),
    (
        "diagnostic.mistralVibe.partialDeny",
        "The rule {rule} blocks only the tool {tool}. Mistral Vibe can still change these files with {other}.",
    ),
    (
        "diagnostic.mistralVibe.permissionOverridden",
        "{key} = {value} has no effect: the approval policy {policy} allows this tool without asking.",
    ),
    (
        "diagnostic.mistralVibe.policyExcluded",
        "enabled_agents or disabled_agents excludes the approval policy {policy}. The documentation does not say which one replaces it; {assumed} is assumed.",
    ),
    (
        "diagnostic.mistralVibe.unknownPolicy",
        "The approval policy {policy} is not known. The default accept-edits is shown; Mistral Vibe may not start with this setting.",
    ),
    (
        "diagnostic.mistralVibe.untrustedProjectConfig",
        "{path} is ignored: the folder is not trusted.",
    ),
    (
        "diagnostic.mistralVibe.windowsShellNames",
        "The documentation calls the Windows shell tool windows_shell, Mistral Vibe 3.2.9 calls it powershell and git_bash. Turning off only one of these may leave the shell on, so it is still shown.",
    ),
    (
        "diagnostic.notARegularFile",
        "Not a regular file; it was not read.",
    ),
    (
        "diagnostic.policyHelper",
        "Managed settings use a policy helper program; its output is not evaluated.",
    ),
    (
        "diagnostic.scopeNotAllowed",
        "{key} = {value} has no effect in project and local settings.",
    ),
    (
        "diagnostic.unexpectedType",
        "Unexpected value at {pointer}: expected {expected}.",
    ),
    (
        "diagnostic.unknownKey",
        "Unknown setting {key}; it was not evaluated.",
    ),
    (
        "diagnostic.unparsableRule",
        "The rule {rule} could not be interpreted.",
    ),
    (
        "diagnostic.unreadableFile",
        "The file could not be read: {error}",
    ),
    (
        "diagnostic.unresolvedPath",
        "The path {path} could not be resolved: {error}",
    ),
    (
        "diagnostic.unresolvedVariable",
        "The variable {variable} is not set; the value is shown unexpanded.",
    ),
    (
        "finding.additionalDirectory",
        "Additional working directory: Claude Code can read and write here. Reading needs no prompt; writing needs one in the default mode, none in acceptEdits, auto or bypassPermissions.",
    ),
    (
        "finding.codex.chatDirectory.full",
        "Used here: folder of a ChatGPT chat, a trace and not a permanent permission. With sandbox {mode} Codex can read and write here and everywhere else without a sandbox.",
    ),
    (
        "finding.codex.chatDirectory.read",
        "Used here: folder of a ChatGPT chat, a trace and not a permanent permission. With sandbox {mode} a chat in this folder can read; writing needs approval.",
    ),
    (
        "finding.codex.chatDirectory.write",
        "Used here: folder of a ChatGPT chat, a trace and not a permanent permission. With sandbox {mode} a chat in this folder can read and write without asking; .git, .codex, .agents and .aws stay read-only.",
    ),
    (
        "finding.codex.denyRead",
        "Managed requirement: Codex's commands may not read here (permissions.filesystem.deny_read).",
    ),
    (
        "finding.codex.fullAccess",
        "Sandbox {mode}: Codex runs commands without a sandbox; they can reach everything the user can.",
    ),
    (
        "finding.codex.mcpServer",
        "Local MCP server '{server}' ({command}): a separate program with your user rights. Codex's sandbox does not restrict it.",
    ),
    (
        "finding.codex.outputDirectory",
        "Used here: output folder of a ChatGPT chat without a project (from the app's state). A trace, not a permanent permission.",
    ),
    (
        "finding.codex.plugin",
        "Plugin {plugin} is enabled: it lets Codex operate other applications or the browser with your user rights, beyond the sandbox. Its own permissions are not evaluated.",
    ),
    (
        "finding.codex.profile.deny",
        "Permission profile {profile}: Codex's commands may neither read nor write here.",
    ),
    (
        "finding.codex.profile.read",
        "Permission profile {profile}: Codex's commands may read here.",
    ),
    (
        "finding.codex.profile.workspaceRoot",
        "Permission profile {profile}: additional workspace root.",
    ),
    (
        "finding.codex.profile.write",
        "Permission profile {profile}: Codex's commands may read and write here.",
    ),
    (
        "finding.codex.protectedPath",
        "Protected: inside a writable folder Codex keeps {name} read-only.",
    ),
    (
        "finding.codex.readEverything",
        "Codex's sandbox allows reading files across the whole computer; it limits writing, not reading.",
    ),
    (
        "finding.codex.slashTmp",
        "/tmp: writable in sandbox mode workspace-write (sandbox_workspace_write.exclude_slash_tmp turns this off).",
    ),
    (
        "finding.codex.tmpdir",
        "Temporary directory ($TMPDIR): writable in sandbox mode workspace-write (sandbox_workspace_write.exclude_tmpdir_env_var turns this off).",
    ),
    (
        "finding.codex.windowsMxcPreferred",
        "Codex prefers the MXC sandbox (features.prefer_mxc), but only if the device supports it. No other Windows sandbox is configured, so commands may otherwise run with the user's rights.",
    ),
    (
        "finding.codex.windowsUnsandboxed",
        "No Windows sandbox is configured ([windows] sandbox): Codex may run commands without a sandbox, with the user's rights.",
    ),
    (
        "finding.codex.workingDirectory.full",
        "Working directory, sandbox {mode}: Codex can read and write here and everywhere else without a sandbox.",
    ),
    (
        "finding.codex.workingDirectory.read",
        "Working directory, sandbox {mode}: Codex can read here; writing is blocked by the sandbox and needs approval.",
    ),
    (
        "finding.codex.workingDirectory.write",
        "Working directory, sandbox {mode}: Codex can read and write here without asking; .git, .codex, .agents and .aws stay read-only.",
    ),
    (
        "finding.codex.writableRoot",
        "Additional writable folder (sandbox_workspace_write.writable_roots): Codex can write here without asking.",
    ),
    (
        "finding.knownProject",
        "Used here: Claude Code has worked in this directory, a trace and not a permanent permission. When started here it reads without a prompt; writing needs one in the default mode, none in acceptEdits, auto or bypassPermissions.",
    ),
    (
        "finding.mcpFilesystemPath",
        "Directory the filesystem MCP server '{server}' may read and write.",
    ),
    (
        "finding.mcpPathArgument",
        "Path argument of the local MCP server '{server}'.",
    ),
    (
        "finding.mcpServer",
        "Local MCP server '{server}' ({command}): a separate program with your user rights. Claude Code's permission rules and sandbox do not restrict it.",
    ),
    (
        "finding.mistralVibe.autoApprove",
        "Approval policy auto-approve: Mistral Vibe reads, writes and runs commands everywhere without asking.",
    ),
    (
        "finding.mistralVibe.folder.classified",
        "Working folder: with the approval policy {policy}, a model decides which actions run here without asking.",
    ),
    (
        "finding.mistralVibe.folder.read",
        "Working folder: Mistral Vibe can read here without asking.",
    ),
    (
        "finding.mistralVibe.folder.read.ask",
        "Working folder: Mistral Vibe can read here after asking.",
    ),
    (
        "finding.mistralVibe.folder.readWrite",
        "Working folder: Mistral Vibe can read and write here without asking.",
    ),
    (
        "finding.mistralVibe.folder.readWrite.ask",
        "Working folder: Mistral Vibe can read and write here after asking.",
    ),
    (
        "finding.mistralVibe.folder.write",
        "Working folder: Mistral Vibe can write here without asking.",
    ),
    (
        "finding.mistralVibe.folder.write.ask",
        "Working folder: Mistral Vibe can write here after asking.",
    ),
    (
        "finding.mistralVibe.mcpServer",
        "Local MCP server '{server}' ({command}): a separate program with your user rights. Mistral Vibe's rules and sandbox do not restrict it.",
    ),
    (
        "finding.mistralVibe.outside.ask",
        "Outside the working folder, Mistral Vibe can use files after asking.",
    ),
    (
        "finding.mistralVibe.outside.classified",
        "Outside the working folder, a model decides which file access runs without asking.",
    ),
    (
        "finding.mistralVibe.rule.read.allow",
        "Rule for {tool}: Mistral Vibe can read these files without asking.",
    ),
    (
        "finding.mistralVibe.rule.read.ask",
        "Rule for {tool}: Mistral Vibe asks before it reads these files.",
    ),
    (
        "finding.mistralVibe.rule.read.deny",
        "Rule for {tool}: Mistral Vibe may not read these files.",
    ),
    (
        "finding.mistralVibe.rule.write.allow",
        "Rule for {tool}: Mistral Vibe can change these files without asking.",
    ),
    (
        "finding.mistralVibe.rule.write.ask",
        "Rule for {tool}: Mistral Vibe asks before it changes these files.",
    ),
    (
        "finding.mistralVibe.rule.write.deny",
        "Rule for {tool}: Mistral Vibe may not change these files.",
    ),
    (
        "finding.mistralVibe.sandbox.default",
        "Shell commands in the sandbox: access to everything without a rule of its own is {access}.",
    ),
    (
        "finding.mistralVibe.sandbox.read",
        "Sandbox rule: shell commands can read here.",
    ),
    (
        "finding.mistralVibe.sandbox.readWrite",
        "Sandbox rule: shell commands can read and write here.",
    ),
    (
        "finding.mistralVibe.shell.allow",
        "Shell commands run without asking, with the user's rights.",
    ),
    (
        "finding.mistralVibe.shell.ask",
        "Shell commands run with the user's rights. Mistral Vibe asks first, except for simple read-only commands in the working folder.",
    ),
    (
        "finding.mistralVibe.shell.classified",
        "Shell commands run with the user's rights; a model decides which ones run without asking.",
    ),
    (
        "finding.mode.auto",
        "Permission mode auto: a classifier approves actions without asking.",
    ),
    (
        "finding.mode.builtInAuto",
        "No permission mode is configured. Claude Code then starts in auto mode in a terminal and in VS Code: a classifier approves actions without asking. Versions before 2.1.283, claude -p and accounts without auto mode start in the default mode, which asks.",
    ),
    (
        "finding.mode.bypassPermissions",
        "Permission mode bypassPermissions: Claude Code skips all permission prompts.",
    ),
    ("finding.noExplanation", "No explanation available."),
    (
        "finding.rule.edit.allow",
        "Allow rule: Claude Code may edit these paths without a prompt.",
    ),
    (
        "finding.rule.edit.ask",
        "Ask rule: Claude Code asks before editing these paths.",
    ),
    (
        "finding.rule.edit.deny",
        "Deny rule: Claude Code may not edit these paths.",
    ),
    (
        "finding.rule.negation",
        "Exception: paths matching this pattern are excluded from the preceding {effect} rules.",
    ),
    (
        "finding.rule.read.allow",
        "Allow rule: Claude Code's file tools may read these paths without a prompt.",
    ),
    (
        "finding.rule.read.ask",
        "Ask rule: Claude Code asks before reading these paths.",
    ),
    (
        "finding.rule.read.deny",
        "Deny rule: Claude Code's file tools may not read these paths. Shell commands that name these paths are blocked as well, other programs are not.",
    ),
    (
        "finding.sandbox.allowRead",
        "Sandbox: shell commands may read here again despite a denyRead setting.",
    ),
    (
        "finding.sandbox.allowWrite",
        "Sandbox: shell commands may additionally write here.",
    ),
    (
        "finding.sandbox.ask",
        "Sandbox: shell commands may only use this after your approval.",
    ),
    (
        "finding.sandbox.credentialDeny",
        "Sandbox: shell commands may not read these credentials. Claude Code's Read tool is not affected.",
    ),
    (
        "finding.sandbox.credentialMask",
        "Sandbox: shell commands see a placeholder instead of these credentials or cannot read them. Claude Code's Read tool is not affected.",
    ),
    (
        "finding.sandbox.denyRead",
        "Sandbox: shell commands may not read here. Claude Code's Read tool is not affected.",
    ),
    (
        "finding.sandbox.denyWrite",
        "Sandbox: shell commands may not write here.",
    ),
    (
        "finding.sandbox.hiddenByDefault",
        "Sandbox: hidden from shell commands by default since Claude Code 2.1.341, except public files such as known_hosts. Some sessions of the desktop app do not hide it, and Claude Code's Read tool is not affected.",
    ),
    (
        "finding.sandboxedShell",
        "Shell commands run in a sandbox: they can read almost the whole computer, but write only to the working directory, the temporary directory and allowed paths.",
    ),
    (
        "finding.unsandboxedShell",
        "Shell commands run without a sandbox and can reach everything the user can.",
    ),
    ("report.access.execute", "execute"),
    ("report.access.read", "read"),
    ("report.access.readWrite", "read write"),
    ("report.access.unknown", "unknown"),
    ("report.access.write", "write"),
    ("report.column.access", "Access"),
    ("report.column.effect", "Effect"),
    ("report.column.explanation", "Explanation"),
    ("report.column.holder", "Held by"),
    ("report.column.path", "Path or rule"),
    ("report.column.scope", "Scope"),
    ("report.column.setting", "Setting"),
    ("report.column.status", "Status"),
    ("report.column.value", "Value"),
    ("report.column.warnings", "Warnings"),
    ("report.count.finding.one", "1 finding"),
    ("report.count.finding.other", "{count} findings"),
    (
        "report.count.hiddenDiagnostic.one",
        "1 informational diagnostic",
    ),
    (
        "report.count.hiddenDiagnostic.other",
        "{count} informational diagnostics",
    ),
    ("report.count.warning.one", "1 warning"),
    ("report.count.warning.other", "{count} warnings"),
    ("report.detected", "Detected."),
    ("report.detectedVersion", "Detected (version {version})."),
    ("report.effect.allow", "allow"),
    ("report.effect.ask", "ask"),
    ("report.effect.deny", "deny"),
    ("report.effect.notApplicable", "not applicable"),
    ("report.from", "from {raw}"),
    (
        "report.generated",
        "Generated by {tool} {version} on {os}. Format version {format}.",
    ),
    ("report.heading.diagnostics", "Diagnostics"),
    ("report.heading.findings", "Findings"),
    ("report.heading.observed", "Observed paths ({count})"),
    ("report.heading.summary", "Summary"),
    (
        "report.hiddenDiagnostics",
        "{diagnostics} hidden; use `--verbose` to show them.",
    ),
    ("report.level.error", "error"),
    ("report.level.info", "info"),
    ("report.level.warning", "warning"),
    ("report.mcpServer", "MCP server {name}"),
    ("report.noLongerExists", "(no longer exists)"),
    ("report.noScanner", "No scanner was run."),
    ("report.notDetected", "Not detected on this system."),
    ("report.scope.managed", "managed"),
    ("report.scope.operatingSystem", "operating system"),
    ("report.scope.project", "project"),
    ("report.scope.projectLocal", "project local"),
    ("report.scope.runtime", "runtime"),
    ("report.scope.session", "session"),
    ("report.scope.user", "user"),
    ("report.severity.high", "high"),
    ("report.severity.info", "info"),
    ("report.severity.low", "low"),
    ("report.severity.medium", "medium"),
    ("report.status.blocked", "blocked"),
    ("report.status.configured", "configured"),
    ("report.status.observed", "observed"),
    ("report.status.potential", "potential"),
    ("report.status.unknown", "unknown"),
    ("report.title", "AI Agent Access Inspector report"),
    ("report.totals", "{findings}, {warnings}."),
    (
        "summary.codex.appMode",
        "Permission mode in the ChatGPT app",
    ),
    ("summary.codex.approvalPolicy", "Approval policy"),
    ("summary.codex.installation", "Installation"),
    ("summary.codex.localSessions", "Sessions on this device"),
    (
        "summary.codex.managedSources",
        "Managed configuration files",
    ),
    (
        "summary.codex.networkAccess",
        "Network access in the sandbox",
    ),
    ("summary.codex.plugins", "Enabled plugins"),
    (
        "summary.codex.profileFiles",
        "Profile files (only used with --profile)",
    ),
    (
        "summary.codex.sandboxMode",
        "Sandbox mode (outside projects)",
    ),
    ("summary.codex.windowsSandbox", "Windows sandbox"),
    ("summary.hooks", "Hooks"),
    ("summary.localMcpServers", "Local MCP servers"),
    ("summary.managedSettings", "Managed settings"),
    ("summary.mistralVibe.approvalPolicy", "Approval policy"),
    (
        "summary.mistralVibe.outsideWorkdir",
        "Outside the working folder",
    ),
    ("summary.permissionMode", "Permission mode"),
    ("summary.projects", "Known projects"),
    ("summary.prompts", "Permission prompts"),
    (
        "summary.readsOutsideWorkingDirectories",
        "File tools reading outside working directories",
    ),
    ("summary.remoteMcpServers", "Remote MCP servers"),
    ("summary.sandbox", "Sandbox"),
    ("summary.shell", "Shell commands"),
    (
        "summary.writesOutsideWorkingDirectories",
        "File tools writing outside working directories",
    ),
    ("value.allowedWithoutPrompt", "allowed without prompt"),
    ("value.approvedOnly", "only what is already allowed"),
    ("value.blocked", "blocked"),
    ("value.codex.app", "ChatGPT app"),
    ("value.codex.cli", "Codex CLI"),
    ("value.codex.mxcPreferred", "mxc, if the device supports it"),
    ("value.codex.required", "required by the administrator"),
    ("value.default", "default"),
    ("value.disabled", "disabled"),
    ("value.enabled", "enabled"),
    ("value.none", "none"),
    ("value.notSupported", "not supported on this system"),
    ("value.raw", "{value}"),
    ("value.refused", "refused without asking"),
    ("value.withPrompt", "with prompt"),
    (
        "warning.appleEvents",
        "Sandboxed commands may start and control other applications outside the sandbox (sandbox.allowAppleEvents).",
    ),
    (
        "warning.codex.denyReadUnelevated",
        "The unelevated Windows sandbox does not enforce deny-read paths.",
    ),
    (
        "warning.codex.fullAccess",
        "Without a sandbox, commands can change or delete any file the user can.",
    ),
    (
        "warning.codex.localSessionsOff",
        "Has no effect: the managed requirements do not let Codex start sessions on this device (allow_local).",
    ),
    (
        "warning.codex.neverAsks",
        "Approval policy never: Codex does not ask before acting.",
    ),
    (
        "warning.codex.notAllowedByRequirements",
        "{value} is not allowed by the managed requirements; Codex falls back to {fallback}.",
    ),
    (
        "warning.codex.windowsMxcPreferred",
        "Whether this device supports the MXC sandbox is not visible; set [windows] sandbox as a fallback.",
    ),
    (
        "warning.codex.windowsUnsandboxed",
        "Commands may run with the user's rights on Windows; set [windows] sandbox to confine them.",
    ),
    (
        "warning.codex.workspaceWriteOnly",
        "Only takes effect in sandbox mode workspace-write; the effective mode here is {mode}.",
    ),
    (
        "warning.codex.writableRootsReplaced",
        "A configuration with higher precedence sets its own writable_roots list, which replaces this one.",
    ),
    (
        "warning.containsHome",
        "Grants {path}, which contains the home directory {home}.",
    ),
    (
        "warning.dangerousMode",
        "Permission mode {mode} lets Claude Code act without asking.",
    ),
    ("warning.filesystemRoot", "Grants the entire filesystem."),
    (
        "warning.homeDirectory",
        "Grants the entire home directory with all personal files.",
    ),
    (
        "warning.likelyMisanchored",
        "{rule} starts with a single slash and is relative to {anchor}, not absolute. Use two slashes for an absolute path.",
    ),
    (
        "warning.managedReadPathsOnly",
        "Has no effect: only allowRead entries from managed settings apply.",
    ),
    (
        "warning.managedRulesOnly",
        "Ignored: only permission rules from managed settings apply (allowManagedPermissionRulesOnly).",
    ),
    (
        "warning.mcpPendingApproval",
        "Claude Code asks for approval before starting this server; until then it is not active.",
    ),
    ("warning.missingPath", "The path does not exist (anymore)."),
    (
        "warning.mistralVibe.askIgnored",
        "The rule has no effect: with auto-approve, Mistral Vibe asks for nothing.",
    ),
    (
        "warning.mistralVibe.autoApprove",
        "Nothing is asked and nothing is blocked: Mistral Vibe also ignores its own deny rules.",
    ),
    (
        "warning.mistralVibe.denyIgnored",
        "The rule has no effect: with auto-approve, Mistral Vibe ignores deny rules.",
    ),
    (
        "warning.mistralVibe.experimentalSandbox",
        "Mistral Vibe's experimental sandbox is switched on. It is undocumented, so what it blocks is not counted here.",
    ),
    (
        "warning.mistralVibe.patternNeverMatches",
        "The rule never matches a file. Mistral Vibe compares it with the full path: ~ is not expanded, and a folder needs a wildcard at the end.",
    ),
    (
        "warning.mistralVibe.shellWithoutPrompt",
        "Shell commands run without asking.",
    ),
    (
        "warning.mistralVibe.smartApprove",
        "A model approves shell commands, not you.",
    ),
    (
        "warning.overriddenByDeny",
        "Overridden by deny rule {rule}; deny takes precedence.",
    ),
    (
        "warning.personalFolder",
        "Grants the personal folder {folder}.",
    ),
    (
        "warning.promptsRefused",
        "Claude Code refuses instead of asking; only commands that are already allowed run.",
    ),
    (
        "warning.sandboxAutoAllow",
        "Commands in the sandbox run without a prompt (sandbox.autoAllowBashIfSandboxed).",
    ),
    (
        "warning.sandboxDisabled",
        "The sandbox is not enabled, so this setting has no effect.",
    ),
    (
        "warning.sandboxExcludedCommand",
        "Commands matching {command} run outside the sandbox.",
    ),
    (
        "warning.sandboxUnsupported",
        "There is no sandbox on native Windows; sandbox.enabled has no effect.",
    ),
    (
        "warning.sensitiveLocation",
        "{location} typically holds credentials.",
    ),
    (
        "warning.shellAllowedWithoutPrompt",
        "The allow rule {rule} lets Claude Code run any shell command without a prompt.",
    ),
    (
        "warning.symlinkElsewhere",
        "Symlink to {target}, outside of {parent}.",
    ),
    (
        "warning.trustNotAccepted",
        "Takes effect only after the project's trust dialog has been accepted.",
    ),
    (
        "warning.unsandboxedRetry",
        "Failed commands may be retried outside the sandbox (sandbox.allowUnsandboxedCommands).",
    ),
    (
        "warning.unsandboxedShell",
        "No sandbox is configured; shell commands run with the user's rights.",
    ),
    ("warning.wholeDrive", "Grants the whole drive {path}."),
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_is_sorted_and_unique() {
        for pair in CATALOG.windows(2) {
            assert!(pair[0].0 < pair[1].0, "{} before {}", pair[0].0, pair[1].0);
        }
    }

    #[test]
    fn catalog_keys_and_placeholders_are_well_formed() {
        let identifier =
            |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '.');
        for (key, template) in CATALOG {
            assert!(identifier(key), "bad key {key}");
            let mut rest = *template;
            while let Some(start) = rest.find('{') {
                let end = rest[start..].find('}').expect("unclosed placeholder") + start;
                let name = &rest[start + 1..end];
                assert!(identifier(name), "bad placeholder {{{name}}} in {key}");
                rest = &rest[end + 1..];
            }
        }
    }

    /// The GUI translates by key; its English file is generated from the
    /// catalog. Regenerate with
    /// `UPDATE_EXPECT=1 cargo test -p inspector-core gui_catalog`.
    #[test]
    fn gui_catalog_is_in_sync() {
        let path =
            std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../src/locales/en.json");
        let catalog: BTreeMap<&str, &str> = CATALOG.iter().copied().collect();
        let actual = serde_json::to_string_pretty(&catalog).unwrap() + "\n";
        if std::env::var_os("UPDATE_EXPECT").is_some() {
            std::fs::write(&path, &actual).unwrap();
            return;
        }
        let expected = std::fs::read_to_string(&path).unwrap_or_default();
        assert!(
            expected.replace("\r\n", "\n") == actual,
            "src/locales/en.json differs from CATALOG. Run \
             `UPDATE_EXPECT=1 cargo test -p inspector-core gui_catalog`."
        );
    }

    #[test]
    fn renders_parameters() {
        let message = Message::new("warning.symlinkElsewhere")
            .arg("target", "/srv")
            .arg("parent", "/home/alice");
        assert_eq!(message.text, "Symlink to /srv, outside of /home/alice.");
        assert_eq!(message.args["target"], "/srv");
    }

    #[test]
    fn missing_parameters_stay_visible() {
        assert_eq!(
            Message::new("warning.wholeDrive").text,
            "Grants the whole drive {path}."
        );
    }

    #[test]
    fn parameters_are_inserted_literally() {
        let message = Message::raw("{value} and {other}");
        assert_eq!(message.text, "{value} and {other}");
    }

    #[test]
    fn serializes_key_args_and_text() {
        let json = serde_json::to_value(Message::raw("bypassPermissions")).unwrap();
        assert_eq!(json["key"], "value.raw");
        assert_eq!(json["args"]["value"], "bypassPermissions");
        assert_eq!(json["text"], "bypassPermissions");
    }

    #[test]
    #[should_panic(expected = "unknown message key")]
    fn unknown_keys_are_caught_in_debug_builds() {
        let _ = Message::new("no.such.key");
    }
}
