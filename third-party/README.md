# Third-party licenses

Every release contains a list of all third-party libraries with version, copyright and full license text. `scripts/third-party-licenses.mjs` builds it, nothing is maintained by hand except this folder.

| Where | How it gets there |
|---|---|
| GUI, *About → open source software* | `pnpm tauri build` runs `pnpm build:release`, which writes `src/generated/third-party-licenses.json` (not in Git) into the frontend |
| CLI archives, `THIRD-PARTY-LICENSES.txt` | `release.yml` runs `node scripts/third-party-licenses.mjs cli <file>` |

Sources of the list:

- Rust crates: `cargo about` with [`about.toml`](../about.toml), for all release platforms together, so the list is the same everywhere
- npm packages: `pnpm licenses list --prod`, plus Vite and Rolldown, which put helper code into the built frontend
- Rust Standard Library: the copyright file of the installed toolchain
- [`components.json`](components.json): what no tool finds. `components` are other bundled programs and C/C++ libraries, `missingTexts` names crates published without a license file. The texts are in `texts/`, taken from the projects' repositories (WebView2 Loader: from its NuGet package)

`cargo about` is needed for a release build: `cargo install --locked cargo-about --version 0.9.3 --features cli`.

## Approved licenses

The build stops if a license is unknown, not approved or without a text. The approved licenses are in `about.toml` and, identically, in `deny.toml`. **Only the maintainer approves a license.** GPL, LGPL and unclear cases are reported, never added on one's own.

## Deliberately not shipped

- **AppImage:** contains about 100 system libraries of Ubuntu, among them WebKitGTK, GTK and GLib under the LGPL. The `.deb` uses the installed ones instead.
- **MSI:** contains a component of the WiX Toolset under the MS-RL.
- **LZMA compression in the NSIS installer:** its module is under the Common Public License 1.0, so `tauri.conf.json` selects zlib.

## When to look at this folder

- After an update of `@tauri-apps/cli`: the versions of NSIS and nsis-tauri-utils in `components.json` (they are set in the Tauri bundler).
- After a Rust update: the version of musl.
- When something new is bundled that is neither a crate nor an npm package: fonts, models, programs, C libraries.
