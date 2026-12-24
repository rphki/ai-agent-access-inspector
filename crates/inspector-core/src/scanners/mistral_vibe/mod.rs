//! Scanner for Mistral Vibe, the coding agent of Mistral (CLI and app),
//! which keeps its files in `~/.vibe`.
//!
//! Specification: `docs/mistral-vibe-scanner.md`.

mod mcp;
mod projects;
mod tools;

use std::collections::HashSet;

use serde_json::Value;

use crate::analysis::path::TargetPath;
use crate::analysis::resolve::resolve_path;
use crate::context::ScanContext;
use crate::model::{
    DetectionResult, DetectionStatus, Diagnostic, DiagnosticCode, DiagnosticLevel, Finding,
    FindingScope, FindingSource, Message, ScanOutput, ScannerMetadata, SourceDocumentation,
    SummaryEntry,
};
use crate::platform::OperatingSystem;
use crate::read::{self, ParsedFile};
use crate::scanner::AgentScanner;
use crate::scanners::claude_code::{pointer_key, unexpected_type};

pub const ID: &str = "mistral-vibe";
const PARSER_VERSION: &str = "1";

pub struct MistralVibeScanner;

impl AgentScanner for MistralVibeScanner {
    fn metadata(&self) -> ScannerMetadata {
        ScannerMetadata {
            id: ID.into(),
            name: "Mistral Vibe".into(),
            description:
                "Approval policy, tool rules, trusted folders, sandbox and MCP servers of Mistral Vibe"
                    .into(),
            parser_version: PARSER_VERSION.into(),
        }
    }

    fn detect(&self, context: &ScanContext) -> DetectionResult {
        let Some(locations) = Locations::new(context) else {
            return DetectionResult::not_detected();
        };
        let evidence: Vec<_> = [&locations.vibe_home, &locations.managed_config]
            .into_iter()
            .filter(|path| read::exists(context, &path.to_string()))
            .map(TargetPath::to_path_buf)
            .collect();
        if evidence.is_empty() {
            return DetectionResult::not_detected();
        }
        DetectionResult {
            status: DetectionStatus::Configured,
            evidence,
            version: None,
        }
    }

    fn scan(&self, context: &ScanContext) -> ScanOutput {
        let Some(locations) = Locations::new(context) else {
            return ScanOutput::default();
        };
        let mut scan = Scan {
            context,
            meta: self.metadata(),
            locations,
            out: ScanOutput::default(),
            seen: HashSet::new(),
        };
        scan.run();
        scan.out
    }
}

/// Where Vibe keeps its files on the scanned system.
pub(crate) struct Locations {
    pub home: TargetPath,
    /// `~/.vibe` or `$VIBE_HOME`.
    pub vibe_home: TargetPath,
    pub managed_config: TargetPath,
}

impl Locations {
    fn new(context: &ScanContext) -> Option<Self> {
        let home = context.home()?;
        let os = context.operating_system;
        let vibe_home = context
            .env_var("VIBE_HOME")
            .and_then(|dir| resolve_path(dir, &home, None).ok())
            .unwrap_or(home.join(".vibe").ok()?);
        let managed_config = match os {
            OperatingSystem::MacOs => {
                "/Library/Application Support/MistralVibe/managed_config.toml".to_string()
            }
            OperatingSystem::Linux => "/etc/mistral-vibe/managed_config.toml".to_string(),
            OperatingSystem::Windows => {
                let program_data = context.env_var("ProgramData").unwrap_or(r"C:\ProgramData");
                format!(r"{program_data}\MistralVibe\managed_config.toml")
            }
        };
        Some(Self {
            home,
            vibe_home,
            managed_config: TargetPath::parse(os, &managed_config).ok()?,
        })
    }

    pub fn in_vibe_home(&self, name: &str) -> TargetPath {
        file(&self.vibe_home, name)
    }
}

pub(crate) fn file(dir: &TargetPath, name: &str) -> TargetPath {
    dir.join(name).expect("static file names are valid")
}

/// Configuration levels, highest precedence first.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Level {
    Managed,
    Project,
    /// `config.toml` and the files in `config.d/`.
    User,
}

impl Level {
    pub fn scope(self) -> FindingScope {
        match self {
            Level::Managed => FindingScope::Managed,
            Level::Project => FindingScope::Project,
            Level::User => FindingScope::User,
        }
    }

    pub fn config_kind(self) -> &'static str {
        match self {
            Level::Managed => "managed-config",
            Level::Project => "project-config",
            Level::User => "config",
        }
    }
}

/// One parsed `config.toml`-style file.
#[derive(Debug)]
pub(crate) struct Layer {
    pub level: Level,
    pub path: TargetPath,
    pub value: Value,
    /// Index of the project for project configuration.
    pub project: Option<usize>,
}

/// The layers that apply in one place, highest precedence first.
pub(crate) struct View<'a> {
    pub layers: Vec<&'a Layer>,
    /// The project's folder; `None` outside a specific project.
    pub folder: Option<&'a TargetPath>,
}

impl<'a> View<'a> {
    fn global(layers: &'a [Layer]) -> Self {
        Self {
            layers: layers.iter().filter(|l| l.project.is_none()).collect(),
            folder: None,
        }
    }

    fn project(layers: &'a [Layer], index: usize, folder: &'a TargetPath) -> Self {
        Self {
            layers: layers
                .iter()
                .filter(|l| l.project.is_none_or(|p| p == index))
                .collect(),
            folder: Some(folder),
        }
    }

    /// The value from the layer with the highest precedence.
    pub fn get(&self, pointer: &str) -> Option<(&'a Layer, &'a Value)> {
        self.layers
            .iter()
            .find_map(|layer| layer.value.pointer(pointer).map(|value| (*layer, value)))
    }

    pub fn get_str(&self, pointer: &str) -> Option<(&'a Layer, &'a str)> {
        let (layer, value) = self.get(pointer)?;
        Some((layer, value.as_str()?))
    }

    pub fn get_bool(&self, pointer: &str) -> Option<bool> {
        self.get(pointer)?.1.as_bool()
    }
}

/// State of one scan run.
pub(crate) struct Scan<'a> {
    pub context: &'a ScanContext,
    pub meta: ScannerMetadata,
    pub locations: Locations,
    pub out: ScanOutput,
    /// Findings and diagnostics already reported by another view.
    seen: HashSet<String>,
}

impl Scan<'_> {
    fn run(&mut self) {
        let cloud = self.locations.in_vibe_home("managed_config_cache.json");
        if read::exists(self.context, &cloud.to_string()) {
            self.diagnostic(
                Diagnostic::new(
                    DiagnosticLevel::Info,
                    DiagnosticCode::UnevaluatedSource,
                    Message::new("diagnostic.mistralVibe.cloudConfig").arg("path", &cloud),
                )
                .file(cloud.to_path_buf()),
            );
        }

        let mut layers = Vec::new();
        let managed = self.locations.managed_config.clone();
        layers.extend(self.read_layer(Level::Managed, managed));
        let user = self.locations.in_vibe_home("config.toml");
        let mut user_layers: Vec<Layer> = self.read_layer(Level::User, user).into_iter().collect();
        // A later file in `config.d/` overrides an earlier one, `config.toml` all of them.
        let fragments = self.locations.in_vibe_home("config.d");
        for name in read::list_dir(self.context, &fragments.to_string())
            .into_iter()
            .rev()
            .filter(|name| !name.starts_with('.') && name.ends_with(".toml"))
        {
            if let Ok(path) = fragments.join(&name) {
                user_layers.extend(self.read_layer(Level::User, path));
            }
        }

        let (projects, decisions) = projects::discover(self);
        layers.extend(projects::read_layers(self, &projects, &decisions));
        layers.extend(user_layers);

        let global = View::global(&layers);
        tools::check(self, &global);
        let policy = tools::Policy::of(&global);
        tools::path_rules(self, &global, &policy);
        tools::computer(self, &global, &policy);
        for (index, project) in projects.iter().enumerate() {
            let view = View::project(&layers, index, &project.path);
            tools::check(self, &view);
            let policy = tools::Policy::of(&view);
            projects::finding(self, project, &view, &policy);
            if view.layers.iter().any(|l| l.project.is_some()) {
                tools::path_rules(self, &view, &policy);
                tools::computer(self, &view, &policy);
            }
        }
        self.summary(&layers, &policy, projects.len());
        mcp::evaluate(self, &layers);
    }

    pub fn os(&self) -> OperatingSystem {
        self.context.operating_system
    }

    /// Several projects share the user configuration and may share a project
    /// file, so the same problem is reported once.
    pub fn diagnostic(&mut self, diagnostic: Diagnostic) {
        let key = format!(
            "{:?}\0{:?}\0{}",
            diagnostic.file, diagnostic.pointer, diagnostic.message.text
        );
        if self.seen.insert(key) {
            self.out.diagnostics.push(diagnostic);
        }
    }

    /// Adds a finding unless another view already reported the same source.
    pub fn finding(&mut self, finding: Finding) {
        let key = format!(
            "{}\0{:?}\0{:?}\0{:?}",
            finding.explanation.text,
            finding.source.file,
            finding.source.pointer,
            finding.target.base_path
        );
        if self.seen.insert(key) {
            self.out.findings.push(finding);
        }
    }

    pub fn source(
        &self,
        config_kind: &str,
        documentation: SourceDocumentation,
        file: &TargetPath,
        pointer: &str,
    ) -> FindingSource {
        FindingSource::new(format!("{ID}/{config_kind}"), documentation, PARSER_VERSION)
            .file(file.to_path_buf())
            .pointer(pointer)
    }

    /// The source of a value in a layer.
    pub fn layer_source(&self, layer: &Layer, pointer: &str) -> FindingSource {
        self.source(
            layer.level.config_kind(),
            SourceDocumentation::Documented,
            &layer.path,
            pointer,
        )
    }

    pub fn derived_source(&self) -> FindingSource {
        FindingSource::new(
            format!("{ID}/derived"),
            SourceDocumentation::Derived,
            PARSER_VERSION,
        )
    }

    pub fn read_toml(&mut self, path: &TargetPath) -> Option<Value> {
        match read::read_toml(self.context, &path.to_string()) {
            ParsedFile::Missing => None,
            ParsedFile::Parsed(value) => Some(value),
            ParsedFile::Failed(diagnostic) => {
                self.diagnostic(diagnostic);
                None
            }
        }
    }

    fn read_layer(&mut self, level: Level, path: TargetPath) -> Option<Layer> {
        let value = self.read_toml(&path)?;
        Some(Layer {
            level,
            path,
            value,
            project: None,
        })
    }

    /// The strings of an array; anything else becomes a diagnostic.
    pub fn strings(&mut self, value: &Value, file: &TargetPath, pointer: &str) -> Vec<String> {
        let Some(values) = value.as_array() else {
            self.diagnostic(unexpected_type(file, pointer, "an array of strings"));
            return Vec::new();
        };
        let mut strings = Vec::new();
        for (i, value) in values.iter().enumerate() {
            match value.as_str() {
                Some(text) => strings.push(text.to_string()),
                None => {
                    self.diagnostic(unexpected_type(file, &format!("{pointer}/{i}"), "a string"));
                    // Keeps the positions of the other entries.
                    strings.push(String::new());
                }
            }
        }
        strings
    }

    fn summary(&mut self, layers: &[Layer], policy: &tools::Policy, projects: usize) {
        let global = View::global(layers);
        let on_off = |on: bool| {
            Message::new(if on {
                "value.enabled"
            } else {
                "value.disabled"
            })
        };
        let outside = global
            .get_str("/outside_workdir")
            .map_or("ask", |(_, value)| value);
        let managed = layers.iter().any(|l| l.level == Level::Managed);
        for (key, label, value) in [
            (
                "approvalPolicy",
                "summary.mistralVibe.approvalPolicy",
                Message::raw(policy.label()),
            ),
            (
                "outsideWorkdir",
                "summary.mistralVibe.outsideWorkdir",
                Message::raw(outside),
            ),
            (
                "sandbox",
                "summary.sandbox",
                on_off(tools::sandbox_enabled(&global)),
            ),
            (
                "managedSettings",
                "summary.managedSettings",
                if managed {
                    Message::raw(1)
                } else {
                    Message::new("value.none")
                },
            ),
            ("projects", "summary.projects", Message::raw(projects)),
        ] {
            self.out
                .summary
                .push(SummaryEntry::new(key, Message::new(label), value));
        }
    }
}
