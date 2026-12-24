//! Which web pages the frontend may open. The frontend is not trusted: it only
//! names a page from this list and never passes an address.

use serde::Deserialize;

/// A page of official documentation. `DocPage` in `src/types/report.ts` holds
/// the same names.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum DocPage {
    ClaudePermissions,
    ClaudeSandbox,
    ClaudeDevContainer,
    CodexSandbox,
    CodexRules,
    CodexSecurity,
    VibePermissions,
    VibeConfiguration,
    DockerInstall,
    DockerVibe,
}

impl DocPage {
    pub fn url(self) -> &'static str {
        match self {
            Self::ClaudePermissions => "https://code.claude.com/docs/en/permissions",
            Self::ClaudeSandbox => "https://code.claude.com/docs/en/sandboxing",
            Self::ClaudeDevContainer => "https://code.claude.com/docs/en/devcontainer",
            Self::CodexSandbox => "https://learn.chatgpt.com/docs/sandboxing",
            Self::CodexRules => "https://learn.chatgpt.com/docs/agent-configuration/rules",
            Self::CodexSecurity => "https://learn.chatgpt.com/docs/agent-approvals-security",
            Self::VibePermissions => {
                "https://docs.mistral.ai/vibe/code/safety-approvals-permissions"
            }
            Self::VibeConfiguration => {
                "https://docs.mistral.ai/vibe/code/cli/configuration-reference"
            }
            Self::DockerInstall => "https://docs.docker.com/sandboxes-cli/install/",
            Self::DockerVibe => "https://docs.docker.com/guides/mistral-vibe-sandbox/",
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(value: &str) -> Result<DocPage, serde_json::Error> {
        serde_json::from_value(serde_json::Value::String(value.into()))
    }

    #[test]
    fn accepts_only_names_from_the_list() {
        assert_eq!(parse("dockerInstall").unwrap(), DocPage::DockerInstall);
        assert!(parse("https://example.com").is_err());
        assert!(parse("file:///etc/passwd").is_err());
        assert!(parse("").is_err());
    }
}
