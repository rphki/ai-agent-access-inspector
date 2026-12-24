import type { Access, Subject } from "../access";

type T = (key: string, args?: Record<string, string | number>) => string;

const MAX_NAMES = 4;

export function subjectName(subject: Subject, t: T): string {
  if (subject.mcpServer !== null) {
    return t("subject.mcp", { name: subject.mcpServer });
  }
  return subject.plugin ?? subject.agentName;
}

export type AccessLabel = "read" | "write" | "readWrite" | "unclear";

export function accessLabel({ read, write }: Pick<Access, "read" | "write">): AccessLabel {
  if (read && write) return "readWrite";
  if (read) return "read";
  return write ? "write" : "unclear";
}

/** The first names, and how many more there are. */
export function joinNames(paths: string[], t: T): string {
  const shown = paths.slice(0, MAX_NAMES).join(", ");
  return paths.length > MAX_NAMES ? t("access.more", { paths: shown, count: paths.length - MAX_NAMES }) : shown;
}

/** The short line below a name: conditions and exceptions of the access. */
export function accessNotes(access: Access, t: T): string {
  const { subject, read, write } = access;
  const notes: string[] = [];
  if (subject.mcpServer !== null) notes.push(t("access.startedBy", { agent: subject.agentName }));
  if (subject.plugin !== null) notes.push(t("access.ofPlugin", { agent: subject.agentName }));
  if (access.inheritedFrom !== null) notes.push(t("access.inherited", { folder: access.inheritedFrom }));
  if (access.shell) notes.push(t("access.shell"));
  if (access.patterns.length > 0) notes.push(t("access.patterns", { patterns: joinNames(access.patterns, t) }));
  if (read !== 2 && write !== 2 && (read === 1 || write === 1)) notes.push(t("access.asksAll"));
  else if (write === 1) notes.push(t("access.asksWrite"));
  else if (read === 1) notes.push(t("access.asksRead"));
  if (access.readOnly.length > 0) notes.push(t("access.readOnly", { paths: joinNames(access.readOnly, t) }));
  if (access.blocked.length > 0) notes.push(t("access.blocked", { paths: joinNames(access.blocked, t) }));
  return notes.join(" · ");
}
