// The question whether access is needed (SPEC.md, Review question): for which
// warnings it is asked and which prompt it offers. The prompt is meant for an
// agent, so the path is the only text in it that comes from a configuration.
// No UI code.
import { COMPUTER_ID, locationWarnings, subjectId, subjectIdOf } from "./access";
import type { Location } from "./access";
import type { Finding } from "./types/report";

type T = (key: string, args?: Record<string, string | number>) => string;

/** Warnings about access that is wide open, not about mistakes in the configuration. */
const OPEN_KINDS = [
  "homeDirectory",
  "filesystemRoot",
  "wholeDrive",
  "broadPath",
  "sensitiveLocation",
  "dangerousMode",
  "unsandboxedShell",
];
const MAX_PATH = 300;

export interface Question {
  prompt: string;
  agents: { id: string; name: string }[];
}

/** `null` if there is nothing to ask about at the location. */
export function question(location: Location, path: string, t: T): Question | null {
  const shown = locationWarnings(location).filter(
    ({ severity, kind }) => (severity === "medium" || severity === "high") && OPEN_KINDS.includes(kind.type),
  );
  if (shown.length === 0) {
    return null;
  }
  const findings = location.findings.filter((finding) =>
    finding.warnings.some((w) => shown.some((s) => s.message.text === w.message.text)),
  );
  const agents = new Map(findings.map((f) => [f.agentId, { id: f.agentId, name: f.agentName }]));
  const kinds = shown.map(({ kind }) => kind.type);
  return { prompt: `${facts(location, findings, kinds, path, t)} ${t("question.prompt.end")}`, agents: [...agents.values()] };
}

function facts(location: Location, findings: Finding[], kinds: string[], path: string, t: T): string {
  if (location.id === COMPUTER_ID) {
    const kind = kinds.includes("unsandboxedShell") ? "shell" : kinds.includes("dangerousMode") ? "mode" : "computer";
    return t(`question.prompt.${kind}`);
  }
  const args = { path: quotable(path) };
  const own = findings.filter((finding) => finding.subject.kind === "agent").map(subjectIdOf);
  const access = location.access.filter((a) => own.includes(subjectId(a.subject)));
  if (access.length === 0) {
    return t("question.prompt.mcp", args);
  }
  const read = access.some((a) => a.read > 0);
  const write = access.some((a) => a.write > 0);
  return t(`question.prompt.${read && write ? "readWrite" : write ? "write" : "read"}`, args);
}

/** A folder name must not be able to end the quotation or add lines to the prompt. */
function quotable(path: string): string {
  const clean = path.replace(/[\p{C}\p{Zl}\p{Zp}"„“”]/gu, "");
  return clean.length > MAX_PATH ? `${clean.slice(0, MAX_PATH)}…` : clean;
}
