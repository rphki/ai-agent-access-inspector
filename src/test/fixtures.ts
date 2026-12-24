// Scan reports for tests, built from the reviewed scanner fixtures.
import linuxBasic from "../../fixtures/claude-code/linux-basic/expected.json";
import malformed from "../../fixtures/claude-code/malformed/expected.json";
import notDetected from "../../fixtures/claude-code/not-detected/expected.json";
import codexApp from "../../fixtures/codex/macos-app/expected.json";
import mistralVibeNotDetected from "../../fixtures/mistral-vibe/not-detected/expected.json";
import type { OperatingSystem, ScanReport, ScanResult, StoredScan } from "../types/report";

export function storedScan(...results: unknown[]): StoredScan {
  return {
    report: {
      formatVersion: "0.1",
      tool: { name: "ai-agent-access-inspector", version: "0.0.0" },
      operatingSystem: "linux",
      results: results as ScanResult[],
    },
    finishedAt: Date.UTC(2026, 10, 1, 12, 0, 0),
  };
}

/** Report from several fixtures of one system. */
export function reportOf(operatingSystem: OperatingSystem, ...results: unknown[]): ScanReport {
  return { ...storedScan(...results).report, operatingSystem };
}

export const CODEX_APP: StoredScan = { ...storedScan(codexApp), report: reportOf("macos", codexApp) };
export const LINUX_BASIC = storedScan(linuxBasic);
/** One result per supported agent; Mistral Vibe is not installed. */
export const ALL_AGENTS = storedScan(linuxBasic, codexApp, mistralVibeNotDetected);
export const MALFORMED = storedScan(malformed);
export const NOT_DETECTED = storedScan(notDetected);
/** Detected, but without findings. */
export const NO_CONFIG = storedScan({ ...notDetected, detection: { ...notDetected.detection, status: "configured" } });
