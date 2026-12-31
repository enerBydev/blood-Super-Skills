# BloodLang SuperSkill — agent instructions (universal block)

This project uses the **BloodLang SuperSkill** knowledge bundle for Blood
(`anomalyco/blood`, <https://blood-lang.org>) and its ecosystem.

## When to use

Load the `bloodlang` skill (or read `skills/bloodlang/SKILL.md`) for ANY Blood /
BloodLang work: `.blood` files, `package.blood`/`workspace.blood`, the `blood`
CLI, compiler/std/pkg, tests/verification/security, or Blood ecosystem tools
(Bloodshot, Switchblade, Bleed, Blood Web, Thorn, bpack, Casket, Blood Watch).

## How to query knowledge (offline, deterministic)

Prefer the `bloodlang_*` MCP tools when the `bloodlang` MCP server is registered.
Otherwise use the CLI (Node >=20, zero dependencies):

```sh
bloodlang route "<task>"                 # which bloodlang-* skill to load
bloodlang search "<query>" --scope guide # guide|skill|compiler|verify? -> use guide/pkg/ecosystem/security
bloodlang guide ownership                # official blood guide card
bloodlang read <root-relative-path>      # full bundled document
bloodlang status                         # pinned Blood version + provenance
```

If `bloodlang` is not on PATH: `node <blood-super-skill>/tools/cli.mjs …`.

## Non-negotiable rules

1. Blood is **early pre-alpha** (no compatibility before 1.0). Check
   `bloodlang status` and the project's `toolchain` pin; verify with
   `blood --version` when a toolchain is installed.
2. Finish gate for code changes: `blood test -k …`, then `blood check`,
   `blood lint`, and `blood build` for binaries. Show real command output; if the
   compiler is absent, say verification was not run.
3. Crypto/TLS (`std.crypto`, BLAKE3, `pkg/tls`, `pkg/jwt`, `pkg/bls`, `pkg/kzg`,
   `pkg/merkle`, `pkg/secp256k1`) is **unaudited**: never recommend it for
   production; use `crypto.awslc`/`tls.awslc` or external TLS.
4. Do not open pull requests on `anomalyco/blood` (external PRs are closed).
   Report bugs via issue templates; security via private GitHub Advisories.
5. `knowledge/upstream/` is a SHA-verified snapshot — never hand-edit it. Update
   with `node tools/cli.mjs sync` (or the scheduled CI workflow), then run
   `npm test && node tools/cli.mjs validate`.
6. Cite the source path/URL for version-sensitive claims; distinguish official
   docs, community indexes and third-party projects.

## Skill map

`bloodlang` (router) · `bloodlang-language` · `bloodlang-cli` ·
`bloodlang-compiler` · `bloodlang-verify` · `bloodlang-ecosystem`.
The full ecosystem source dossier is
`knowledge/community/2026-12-30-ecosystem-sources-dossier.md`.