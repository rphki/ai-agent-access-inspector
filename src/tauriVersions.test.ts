import { expect, it } from "vitest";
import cargoLock from "../Cargo.lock?raw";
import packageJson from "../package.json?raw";

// `tauri build` stops if the npm package and the Rust crate differ in their
// minor version. Without this test, only a release would show it.
it("uses the same minor version of Tauri in the frontend and in Rust", () => {
  const minor = (version: string | undefined) => version?.split(".").slice(0, 2).join(".");
  const npm = (JSON.parse(packageJson) as { dependencies: Record<string, string> }).dependencies["@tauri-apps/api"];
  const rust = /name = "tauri"\nversion = "([^"]+)"/.exec(cargoLock)?.[1];
  expect(rust).toBeDefined();
  expect(minor(npm)).toBe(minor(rust));
});
