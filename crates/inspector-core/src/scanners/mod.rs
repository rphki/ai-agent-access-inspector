//! Scanners for individual agents.

pub mod claude_code;
pub mod codex;
pub mod demo;
pub mod mistral_vibe;

use crate::scanner::AgentScanner;

/// Scanners for real agents; they run by default.
pub(crate) const REAL: &[&dyn AgentScanner] = &[
    &claude_code::ClaudeCodeScanner,
    &codex::CodexScanner,
    &mistral_vibe::MistralVibeScanner,
];

/// Scanners that only run when selected explicitly.
pub(crate) const EXTRA: &[&dyn AgentScanner] = &[&demo::DemoScanner];
