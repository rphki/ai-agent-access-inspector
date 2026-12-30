# Release process

Releases are built and published by [`.github/workflows/release.yml`](../.github/workflows/release.yml). A release contains the desktop application (GUI) and the command line tool (CLI) for macOS, Windows and Linux.

## 1. What a release contains

GUI installers, built with `pnpm tauri build` in the job `gui`:

| File | Platform |
|---|---|
| `ai-agent-access-inspector-gui-<version>-macos-universal.dmg` | macOS 11+, Apple Silicon and Intel |
| `ai-agent-access-inspector-gui-<version>-windows-x64-setup.exe` | Windows x64, installer (NSIS) |
| `ai-agent-access-inspector-gui-<version>-linux-amd64.deb` | Debian, Ubuntu and derivatives (built on Ubuntu 22.04) |

The same three installers are also there under fixed names: `ai-agent-access-inspector-mac.dmg`, `ai-agent-access-inspector-windows-setup.exe` and `ai-agent-access-inspector-linux.deb`. Websites link to them with `https://github.com/rphki/ai-agent-access-inspector/releases/latest/download/<name>`, which always leads to the latest version. Do not change these names.

CLI archives, built in the job `build`:

| Archive | Platform |
|---|---|
| `ai-agent-access-inspector-<version>-aarch64-apple-darwin.tar.gz` | macOS, Apple Silicon |
| `ai-agent-access-inspector-<version>-x86_64-apple-darwin.tar.gz` | macOS, Intel |
| `ai-agent-access-inspector-<version>-x86_64-unknown-linux-musl.tar.gz` | Linux x86_64, statically linked (no glibc requirement) |
| `ai-agent-access-inspector-<version>-x86_64-pc-windows-msvc.zip` | Windows x64 |
| `SHA256SUMS` | SHA-256 checksums of all files |

Each CLI archive contains the binary, `LICENSE`, `NOTICE`, `THIRD-PARTY-LICENSES.txt`, `README.md` and `CHANGELOG.md`. The GUI shows the third-party licenses in its About window. The build stops if a license is not approved, see [third-party/README.md](../third-party/README.md), which also explains why there is no AppImage and no MSI.

**Signing:** the macOS app is signed with an Apple Developer ID and notarized if the repository has the Apple credentials as secrets. [`scripts/sign-macos.sh`](../scripts/sign-macos.sh) lists them, runs the build and then checks the app inside the DMG. Without the secrets, the run shows a warning and the app is only signed ad hoc (`bundle.macOS.signingIdentity: "-"` in `src-tauri/tauri.conf.json`), which lets it run on Apple Silicon but does not satisfy Gatekeeper. With some of them missing, the build fails. The Windows installer is signed in the same way with Microsoft Artifact Signing, see [`scripts/sign-windows.sh`](../scripts/sign-windows.sh); without its secrets it carries no signature. The CLI is not signed. The README explains how users open the unsigned Windows installer (*Run anyway* in SmartScreen); for the CLI on macOS, `xattr -d com.apple.quarantine ai-agent-access-inspector` removes the quarantine attribute.

Versions with a suffix such as `1.0.0-beta.1` are published as pre-releases. All others, including `0.x`, are normal releases, because GitHub leaves pre-releases out of `releases/latest`.

## 2. Making a release

1. Make sure `main` contains everything for the release. Merges start no CI; the release workflow itself runs the full checks. To find problems early, start them by hand: `gh workflow run ci.yml`.
2. Set the version in the root `Cargo.toml` (`[workspace.package] version`) **and** in `package.json`, then run `cargo build` so `Cargo.lock` is updated. The GUI takes its version from `Cargo.toml`; the workflow fails if `package.json` differs.
3. In `CHANGELOG.md`, rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD` and add a new empty `## [Unreleased]` section above it. The release notes are taken from this section.
4. Open a pull request with these changes ("Release vX.Y.Z") and merge it. The changed version in `Cargo.toml` starts the release workflow on `main`.
5. When the run is finished, check the CodeQL findings; the run includes the scan. There must be no open findings under *Security → Code scanning*, or in the terminal:

   ```bash
   gh api "repos/{owner}/{repo}/code-scanning/alerts?state=open" -q '.[].rule.id'
   ```

   The release workflow does not stop on findings.
6. Open the draft under *Releases*. Install at least the installer for your own system from there. If you replace a file, also replace its copy under the fixed name and `SHA256SUMS`.
7. Click *Publish release*. This creates the tag.

The workflow

1. checks that `package.json` has the same version, that it is not released yet and that `CHANGELOG.md` has a section for it,
2. runs the full checks of `ci.yml` on macOS, Linux and Windows (format, Clippy, tests, frontend, audits); if one fails, nothing is built,
3. builds the CLI and the GUI on all three systems and packages the archives and installers,
4. copies the installers to their fixed names and creates `SHA256SUMS`,
5. creates the draft release with all files, the checksums and the changelog section as notes. The run summary links to it.

Started by hand (*Actions → Release → Run workflow*, or `gh workflow run release.yml`), the workflow only checks and builds; the files are attached to the run. With *Prepare a draft release* ticked, it also creates the draft, for example after a failure.

## 3. Verifying a download

```bash
shasum -a 256 -c SHA256SUMS --ignore-missing    # macOS
sha256sum -c SHA256SUMS --ignore-missing        # Linux
```

On Windows: `Get-FileHash <file> -Algorithm SHA256` and compare with `SHA256SUMS`.

The checksums prove that a download matches what the workflow built, not who built it; that is what the signature of the macOS app adds.

## 4. Permissions

The build jobs only read the repository. The CodeQL job may additionally upload its results (`security-events: write`). Only the final draft job has `contents: write`, and only when a release is prepared. It uses the workflow's own `GITHUB_TOKEN`. The only other secrets are the credentials for signing, which only the steps that build the macOS app and the Windows installer receive. No third-party release action is used: the GUI is built with the project's own `@tauri-apps/cli` from `pnpm-lock.yaml`, and the release is created with `gh`. Drafts can only be published by people with write access to the repository.

## 5. If something goes wrong

- **Checks or build fail:** fix on `main`, then start the workflow by hand with *Prepare a draft release* ticked. It replaces a draft that is already there. No tag exists yet.
- **Release published with a problem:** do not replace artifacts of a published release; publish a new patch version instead.
