// The list of third-party licenses, built by scripts/third-party-licenses.mjs
// for every release build. It does not exist during development.

export interface Library {
  name: string;
  version: string;
  /** SPDX expression. */
  license: string;
  copyright: string[];
  source: string;
  /** Indexes into `LicenseList.texts`. */
  texts: number[];
}

export interface LicenseList {
  libraries: Library[];
  texts: string[];
}

const files = import.meta.glob<LicenseList>("./generated/third-party-licenses.json", { import: "default" });

export async function loadLicenses(): Promise<LicenseList> {
  const [load] = Object.values(files);
  return load ? load() : { libraries: [], texts: [] };
}
