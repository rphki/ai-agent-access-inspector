// Types of the saved history, see `src-tauri/src/commands/history.rs`.
import type { Access } from "../access";
import type { OperatingSystem } from "./report";

export interface HistoryPlace {
  /** `null` for the whole computer. */
  path: string | null;
  isFile: boolean;
  access: Access[];
}

export interface HistoryState {
  /** Milliseconds since the Unix epoch. */
  savedAt: number;
  operatingSystem: OperatingSystem;
  /** App version, if this was the first difference after an update. */
  afterUpdate: string | null;
  places: HistoryPlace[];
  /** Places of the state before that are gone because the folder does not exist any more. */
  missing: string[];
  /** Files that could not be read, by agent. */
  broken: Record<string, string[]>;
}

export interface History {
  formatVersion: number;
  /** App version of the last scan. */
  appVersion: string;
  /** Oldest first. */
  states: HistoryState[];
}
