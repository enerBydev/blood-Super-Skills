---
name: bloodlang-cli
description: >-
  Blood CLI and toolchain operations: blood new/check/test/build/run/lint/fmt?/map/show/guide/pkg/toolchain/update/rewrite/bench/profile/cache/lsp, package.blood and workspace.blood manifests, caps/grants, editor setup (VS Code, Cursor, Windsurf, Zed, Neovim, Sublime, Tree-sitter), Homebrew/AUR/install scripts/Thorn distribution, migrations and upgrades. Use when the artifact is build configuration, environment setup, editor/LSP or package management. Para instalar o configurar Blood/BloodLang y sus editores.
metadata:
  stack: bloodlang
  domain: cli-tooling
  blood_pinned: "v0.0.28"
---

# Blood CLI, toolchain and editors skill

Load after `bloodlang` router for installation, the `blood` command, manifests,
package management, migrations and editor/LSP setup.

## 1. Canonical references in the bundle

- Full CLI table + install scripts: `knowledge/upstream/blood-core/skills/blood/SKILL.md` ("The CLI", "Install").
- Packages/manifests/caps: `knowledge/upstream/blood-core/docs/guide/packages.md`.
- Upgrading/migrations: `knowledge/upstream/blood-core/docs/guide/upgrading.md` and `knowledge/upstream/blood-core/releases/migrations/to-*.blood`.
- Targets/cross-compilation: `knowledge/upstream/blood-core/docs/targets.md`.
- Windows bootstrap: `knowledge/upstream/blood-core/docs/windows-bootstrap.md`.
- Editors: `knowledge/upstream/blood-core/editors/README.md` plus `editors/{nvim,sublime,textmate,zed}/README.md`.
- Release/distribution process (maintainer view): `knowledge/upstream/blood-core/docs/releasing.md`.
- Live release metadata: `knowledge/_meta/releases.json`; update feeds `https://anoma.ly/release/blood/cli/stable.json`.

## 2. Install / upgrade (user machines)

Requirements: macOS 15+ Apple Silicon (Xcode CLT); Linux x86-64 (glibc 2.27+,
Clang 16+, Haswell/Zen+ or `BLOOD_CPU=generic`) or arm64 (Graviton2/Pi5);
Windows 10/11 x86-64 experimental (Clang 16+, lld-link, MSVC Build Tools).

```sh
# POSIX (verifies SHA-256, installs under ~/.blood with versioned toolchains)
curl -fsSL https://blood-lang.org/install.sh | sh
export PATH="$HOME/.blood/bin:$PATH"
blood --version

# Homebrew
brew install anomalyco/tap/blood

# Arch (three mutually related packages; prefer blood-lang-bin for the official binary)
#   blood-lang (source)  blood-lang-bin (official binary)  blood-lang-git
yay -S blood-lang-bin

# Thorn (JS-recipe package manager, itself in Homebrew anomalyco/tap/thorn)
thorn install blood
```

Windows: download/run `install.ps1` (per-user, zero-UAC) or the release `.zip`;
see `docs/windows-bootstrap.md`. Intel macOS is cross-compile only.

- `blood update` / `blood update --check` (exit 0 current, 1 available, 2 error);
  toolchains live in `~/.blood/toolchains`; cache in `~/.cache/blood`
  (`%LOCALAPPDATA%\blood\cache`).
- Pin a project compiler with `toolchain: "X.Y.Z"` (no `v`) in root
  `workspace.blood` or `package.blood`; `blood toolchain install|list|default|use`.
- Migrate syntax/APIs: `blood rewrite --to X.Y.Z [--from A.B.C] [--apply]`
  (preview without `--apply`); release assets also include `UPGRADE.md` and
  `api-diff.txt`.

## 3. The command surface (v0.0.28)

| Area | Commands |
| --- | --- |
| Start/inspect | `blood new [PATH] [--name PKG] [--lib|--workspace]`, `blood guide [topic|list]`, `blood show [--sig|--docs|--callers|--expanded] SYM…`, `blood map [PATH|GLOB…] [--sig] [--docs] [--deps] [--outline] [--kind …]`, `blood load DIR` |
| Check/lint/migrate | `blood check [PATH|SYM…]`, `blood lint [--fix [--dry-run]] [--dead …]`, `blood rewrite …` |
| Tests | `blood test [TARGET…] [-k TEXT] [--list] [--all-reaching] [--dev|--release] [--seed N|--seeds N|START:COUNT|--fuzz N|Ns] [--replay TOKEN] [--trials N] [--shrink-probes N] [--engine vm|native] [--trace] [--timeout …] [--slowest N] [--show-output] [--update]` |
| Build/run | `blood build [ENTRY] [-o OUT] [--dev] [--emit exe|dylib|cdylib|staticlib|ir] [--target TRIPLE]`, `blood run [--dev|--release] [ENTRY|FILE.blood] [-- ARGS]` |
| Measure | `blood bench [-k SUB] [--compare REF] [--save] [--twin]`, `blood profile ENTRY [--alloc] [--heap-live] [--compare TAG]` |
| Packages/cache | `blood pkg add|remove|update|lock|fetch|why|info|search`, `blood cache prune [--max-gb N] [--dry-run]` |
| Toolchains | `blood toolchain install|list|default|use`, `blood update [--check|--offline]` |
| Editor | `blood lsp` (stdio: diagnostics, hover, definition, symbols, folding; completion/rename/references not yet in the official LSP) |

Global flags include `--db DIR`/`--store-branch NAME` (store-backed workflow),
`--json`, `--format=tty|compact|json`, `--color`, `--frozen` (offline/locked),
`--read-only-store`, `--all-errors`, `--self-profile[-json]`.

Key semantics: `check`/`test`/`build` never edit files; non-test files run sibling
`*_tests.blood` plus 1-hop callers; `blood test` exits `2` when nothing matches;
`--all-reaching`/`BLOOD_TEST_ALL_REACHING=1` is required for very large test
selections.

## 4. Manifests and capabilities

`package.blood`:

```blood
Package {
  name: "app",
  entry: "app.main",
  deps: [
    Dep { name: "regex", source: .Blood },
    Dep { name: "http", source: .Blood, caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler] },
  ],
  test_deps: [Dep { name: "verify", source: .Blood }],
}
```

- Sources: `.Blood` (fetched at the compiler's tag), `.Path { path }`,
  `.Git { url, tag|branch|rev, path? }`; `package.lock` pins contents.
- Capabilities: `.Fs .Net .Process .Env .Stdio .Tty .Clock .Random .Db .Scheduler`;
  omitted = all locally, **none for fetched packages**. Transitive deps need
  `Grant { via: ["direct", "transitive"], source: .Blood, caps: [...] }` in
  `workspace.blood`. `allow_ffi: true` grants trusted native code (not a sandbox).
- Workspace members: `Workspace { members: ["std", "compiler", "pkg/**", "apps/*", …] }`.

## 5. Editors

- **VS Code/Cursor/Windsurf/VSCodium:** official TextMate extension is packaged
  from `editors/textmate/` (`package.json` publisher `anomalyco`, name `blood`);
  debug via CodeLLDB per its README. The official extension is **not** published
  under the Anomaly publisher; community marketplace extensions exist
  (`legacycodehq.blood` is the most complete: LSP, rename, Test Explorer, debugger).
- **Zed:** install `editors/zed/` as a dev extension; queries are byte-copies of
  the tree-sitter queries.
- **Neovim:** `editors/nvim/` (ftdetect/ftplugin/indent/queries) + start
  `blood lsp`; follow its README.
- **Sublime:** copy `editors/sublime/blood.tmLanguage`.
- **Tree-sitter:** authoring grammar in `editors/tree-sitter/`; generated parser
  mirror `anomalyco/tree-sitter-blood` (ABI 15). Standalone TextMate mirror:
  `anomalyco/blood-textmate` (also for Shiki/GitHub Linguist).
- Community: Emacs `GodJeam/blood-ts-mode`; marketplace/Open VSX lists in
  `shared/sources.json`.

## 6. Distribution channels (provenance)

GitHub Releases (archives + `SHA256SUMS.txt` + `UPGRADE.md` + `api-diff.txt` +
`api-sigs.tar.gz`), `anoma.ly/release/<tool>/cli/<channel>.json`, Homebrew
`anomalyco/tap` (formulae `blood`, `bloodshot`, `thorn`, `casket`, `blood-tools`,
`b*`; cask `switchblade`), AUR (`blood-lang*`, `blood-tools-bin`, `bloodshot-bin`,
`switchblade-bin`), Thorn registry (`blood`, `blood-bin`, `bloodshot`, `bpack`,
`ffi`). Scoop has **no** Blood package (bucket archived, only sst/torpedo).

## 7. Troubleshooting quick map

- Old compiler pin / "oldest allowed version" → update `toolchain` and run
  `blood toolchain install`.
- Cache weirdness → `blood cache prune` or move/clear `~/.cache/blood`; never trust
  a `.blood/` cache folder from an untrusted repo (delete it).
- Windows failures → `docs/windows-bootstrap.md`; Windows is experimental in 0.x.
- Missing symbol → `blood pkg search` then `blood pkg add`; check the "Already
  Exists" table before writing helpers.
- Diagnostic code meaning → `knowledge/upstream/blood-core/skills/blood/references/errors.md`.