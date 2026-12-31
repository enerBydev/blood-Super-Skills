# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Federated documentation in two git submodules: `docs/public` (HTTPS, public product docs) and `docs/internal` (SSH, private program docs), with `docs/README.md` federation guide (#3 / ISS-001).
- Zero-dependency docs auditor `scripts/audit-docs.mjs` and fixture/real-repo tests `tests/docs-audit.test.mjs`; npm scripts `docs:audit`, `docs:audit:public`, `docs:audit:internal` (#3 / ISS-001).
- Formal program and governance documentation: internal program, roadmap, issue catalog (all 10 issues), file plan, quality gates, risk register, operations protocol, decision log and evaluation log; public requirements, architecture, API, testing, observability (five pillars), harnesses, provenance, release and ADR-0001..ADR-0008 (#4 / ISS-002).
- Repository governance: `CONTRIBUTING.md`, `SECURITY.md`, `SUPPORT.md`, `CODEOWNERS`, issue and pull request templates, `.editorconfig`, `.gitattributes`, and `tests/governance.test.mjs` (#4 / ISS-002).

### Changed

- `README.md` and `AGENTS.md` updated with governance, docs federation and current snapshot facts (491 files, 4,562,846 bytes, 480 documents, 2523 sections, 17 guide cards).
- `CHANGELOG.md` normalized to Keep a Changelog format with an `[Unreleased]` section.

### Fixed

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
