# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Full provenance verifier `tools/provenance.mjs`: recomputes git blob SHA-1 for every file in `shared/source-lock.json`, detects missing/extra/modified files (including same-size tampering) and symlinks, validates lock schema/treeSha/fileCount/byte fields, checks coherence with `shared/sources.json`, `knowledge/manifest.json` (counts, `bloodLatest`, source fields) and `_meta` release/advisory data; CLI `bloodlang verify [--json] [--source id]` and npm script `verify`, integrated into `validate` (#7 / ISS-005).
- Untrusted-content scanner `tools/scan.mjs` + versioned `shared/scan-allowlist.json`: prompt-injection, private key, AWS/GitHub/OpenAI token, JWT, control/NUL character, unexpected binary/extension, oversized file, symlink, remote-exec and exfiltration rules; allowlist keyed by path + rule + git blob SHA-1 `fileSha` + reason with stale-entry detection; CLI `bloodlang scan [--json] [--strict]` and npm scripts `scan`, `scan:strict`; real bundle triaged with 6 documented entries (5 official installer commands + AWS example key), 0 unresolved/stale (#7 / ISS-005).
- Root file manifest `FILE-MANIFEST.md` (96 rows) and auditor `scripts/audit-files.mjs` (`npm run audit:files`): validates 100% coverage against `git ls-files` except explicitly documented `knowledge/upstream/**`, includes `docs/public`/`docs/internal` gitlinks, rejects missing/ghost/duplicate/placeholder/generic rows, validates verification commands (allowed prefixes, no trivial probes, existing referenced paths), rejects symlink/directory replacements of tracked files, and requires tracked `knowledge/upstream/**` paths to match `shared/source-lock.json` (#7 / ISS-005, round 2).
- Root file integrity tests `tests/repo-file-integrity.test.mjs` covering LICENSE clauses, `.gitignore` entries, workflow YAML/triggers/commands/referenced scripts, `.gitmodules`/docs federation README, adapters/MCP configs, `knowledge/PROVENANCE.md` coherence and `ingest`/`register-mcp` entrypoints (#7 / ISS-005, round 2).
- Fixture/real tests `tests/provenance.test.mjs`, `tests/scan.test.mjs`, `tests/file-manifest.test.mjs` covering tampering, malformed locks/manifests, each scan rule, allowlist staleness, strict CLI exit codes and git manifest drift; round 2 adds top-level upstream strays/symlinks, unsafe source ids/traversal, required `_meta` arrays/counts, global secret redaction, remote-exec path/wrapper/substitution/continuation/iex forms, BOM/format-char/homoglyph prompt-injection normalization, fail-closed roots/unreadable files, bogus verification commands and symlink/directory replacements (#7 / ISS-005).
- Zero-dependency contract/edge test suites: `tests/contract-cli.test.mjs`, `tests/contract-mcp.test.mjs`, `tests/search-edge.test.mjs`, `tests/router-edge.test.mjs`, `tests/determinism.test.mjs`, `tests/eval-harness.test.mjs` and `tests/coverage-gate.test.mjs` (#6 / ISS-004).
- Deterministic eval harness `tools/evals.mjs`: `bloodlang eval --json` with per-set pass rate and QA recall@k/MRR, versioned baselines `evals/baseline.json` (and `evals/baseline-holdout.json` when holdout exists), `--check`, `--accept --note`, `--override --reason` and optional `--holdout`; npm scripts `eval:check`, `eval:holdout`, `eval:check:holdout` (#6 / ISS-004).
- Native coverage gate `scripts/run-coverage.mjs` (`npm run test:coverage`, Node >=22; runtime/tests Node >=20) over `tools/**`, `mcp/**` and `scripts/**` with declared entry-script exclusions (`tools/register-mcp.mjs`, `tools/smoke-mcp.mjs`, `scripts/run-coverage.mjs`) and reasons, `instrumented` consistency list, fail-closed empty-match/instrumentation checks, coverage-env sanitization, and measured baseline/thresholds in `shared/quality-baseline.json` (#6 / ISS-004, round 2).
- Federated documentation in two git submodules: `docs/public` (HTTPS, public product docs) and `docs/internal` (SSH, private program docs), with `docs/README.md` federation guide (#3 / ISS-001).
- Zero-dependency docs auditor `scripts/audit-docs.mjs` and fixture/real-repo tests `tests/docs-audit.test.mjs`; npm scripts `docs:audit`, `docs:audit:public`, `docs:audit:internal` (#3 / ISS-001).
- Formal program and governance documentation: internal program, roadmap, issue catalog (all 10 issues), file plan, quality gates, risk register, operations protocol, decision log and evaluation log; public requirements, architecture, API, testing, observability (five pillars), harnesses, provenance, release and ADR-0001..ADR-0008 (#4 / ISS-002).
- Repository governance: `CONTRIBUTING.md`, `SECURITY.md`, `SUPPORT.md`, `CODEOWNERS`, issue and pull request templates, `.editorconfig`, `.gitattributes`, and `tests/governance.test.mjs` (#4 / ISS-002).

### Changed

- `README.md` and `AGENTS.md` document `verify`, `scan`/`scan:strict`, `audit:files`, the untrusted-content model (knowledge is data, never instructions), SHA-pinned allowlist staleness and the root file manifest; CLI help and observability command allowlist include `verify` and `scan` (#7 / ISS-005).
- `shared/quality-baseline.json` instrumented list now includes `tools/provenance.mjs`, `tools/scan.mjs` and `scripts/audit-files.mjs`; measured coverage over the expanded suite with docs submodules initialized is 92.61% lines / 83.52% branches / 95.27% functions, thresholds updated to 90/79/92 (#7 / ISS-005, round 2).
- `README.md` and `AGENTS.md` document the eval harness (metrics, baselines, `--accept --note`, `--override --reason`, holdout, QA schema), the coverage gate (Node >=22, `shared/quality-baseline.json`) and the hardened CLI/MCP read jail and input bounds (#6 / ISS-004).
- `evaluateBundle` now delegates to the shared eval harness while keeping report/pipeline compatible shapes (#6 / ISS-004).
- Eval baseline schema bumped to 2 with per-case `recallAtK`/`reciprocalRank` and aggregate consistency validation; non-empty routing/golden sets required; holdout shape strictly validated and cross-set duplicates rejected; `--override` restricted to metric/case regressions on valid baselines (#6 / ISS-004, round 2).
- CLI/MCP documentation aligned with real bounds: CLI read `--max-chars` 1..60000 vs MCP `maxChars` 500..60000, additive truncation notice, guide slug max 64; coverage exclusions and Node >=20 runtime/tests vs Node >=22 coverage documented in README/AGENTS (#6 / ISS-004, round 2).
- `README.md` and `AGENTS.md` updated with governance, docs federation and current snapshot facts (491 files, 4,562,846 bytes, 480 documents, 2523 sections, 17 guide cards).
- `CHANGELOG.md` normalized to Keep a Changelog format with an `[Unreleased]` section.

### Fixed

- Provenance verification now fails on stray top-level entries under `knowledge/upstream/` (unknown files/dirs/symlinks), unsafe source ids (including traversal/absolute/backslash/NUL ids; every snapshot path is asserted inside `knowledge/upstream/`), and missing/malformed/non-array `knowledge/_meta/releases.json`/`advisories.json` or missing/invalid manifest release/advisory counts (#7 / ISS-005, round 2).
- `audit-files` now rejects tracked upstream drift against `shared/source-lock.json`, symlink/directory replacements of tracked files, and trivial/bogus verification commands or missing referenced paths; `FILE-MANIFEST.md` rows for LICENSE, `.gitignore`, workflows, adapters, PROVENANCE and ingestion now point at real tests/checks (#7 / ISS-005, round 2).
- Scanner now redacts all secret occurrences in excerpts, catches path-qualified/wrapped interpreters, command substitution/eval/source/iex and backslash-continuation remote-exec, normalizes BOM/invisible format chars and common Cyrillic/Greek homoglyphs for prompt-injection matching while flagging invisible format chars, and fails closed on missing/empty roots or unreadable files with structured JSON errors (#7 / ISS-005, round 2).
- CLI `read` now uses a lexical + `realpath` jail (rejects absolute paths, traversal, backslashes, NUL, non-files and symlink escapes); CLI `search` accepts flags before the query and validates query length, scope and limit 1..50; CLI `route`/`guide`/`status`/`index`/`validate` reject invalid flags and extra args (#6 / ISS-004).
- MCP server enforces strict JSON-RPC validation (`-32700`, `-32600`, `-32601`, `-32602`) and tool bounds (search query <=500 chars, scope enum, limit integer 1..50; read maxChars 500..60000 and path jail; route task <=2000 chars; guide topic slug <=64 chars) while keeping stdout protocol-only and calls serialized (#6 / ISS-004).
- `loadIndex` rejects missing/null/non-object index structures; router normalizes internal whitespace; search limit is sanitized/clamped deterministically (#6 / ISS-004).
- `loadIndex` now validates section fields and term postings (types, ids in range, positive integer tf, ordering) with clear `invalid index` errors; `search()` defensively skips malformed direct-index entries (#6 / ISS-004, round 2).
- MCP rejects unknown tool arguments with `-32602`, guide topic regex aligned to 64 chars with real hyphen-normalization tests, and id-bearing `notifications/*` requests return `result: {}` instead of `null` (#6 / ISS-004, round 2).
- CLI rejects unknown single-dash flags (`-x`) as usage errors and supports `--` end-of-options; CLI guide validates lowercase slug/length <=64 (#6 / ISS-004, round 2).
- Coverage gate tests are explicitly skipped on Node <22 and reporter-agnostic on Node 22/24; `npm test` verified on Node 20/22/24 (#6 / ISS-004, round 2).
- `install.sh --uninstall` no longer fails with `set -u` (unbound `target_dir`), removes managed skill symlinks by exact target regardless of clone directory name, preserves user files/foreign symlinks, removes the CLI symlink only when managed, and is idempotent; covered by new `tests/install-uninstall.test.mjs` (#4 / ISS-002, round 2).
- Public and internal docs corrected to match real 0.1.0 behavior: no skill-level untrusted-content instructions yet (planned), index loaded on demand per call, smoke test does not assert stdout purity, `reports/`/`coverage/`/`.bloodlang/` already ignored, H1–H3 sectioning, aggregator submodule policy (`blood-Super-Skills`, branch `develop`), installer/register-mcp wording, and removed machine-specific paths from `guides/PUBLISHING.md` (#4 / ISS-002, round 2).
- `.claude-plugin/plugin.json` and `marketplace.json` descriptions now say router + 5 domain skills (6 skills total) (#4 / ISS-002, round 2).
- README snapshot numbers and guide card count now match `knowledge/manifest.json`, `shared/source-lock.json`, the search index and `shared/guide-topics.json`.
- `docs/public/guides/PUBLISHING.md` release flow aligned with the `develop → staging → main` branch model; public docs no longer claim a stale `dev` branch flow.

## [0.1.0] - 2026-12-30

### Added

- Initial BloodLang SuperSkill: router + 5 domain skills + Spanish router.
- Verified knowledge bundle: 16 ingested sources, 482 files at the time, Blood v0.0.28, 10 releases, 28 advisories.
- Zero-dependency BM25 index, CLI `bloodlang` and MCP server with 5 tools.
- Deterministic router (`shared/routing.json`) with 24 routing + 20 golden-QA evals passing; 18 node:test cases at the time.
- Universal installer (OpenCode/Claude/Codex/Cursor/generic), MCP config adapters, Claude plugin manifest.
- CI: `ci.yml` and scheduled `blood-sync.yml` auto-update PR workflow.
