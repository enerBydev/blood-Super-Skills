# File Manifest

Scope: every file tracked in the main repository (rooted at this repo) must have exactly one row below, verified against `git ls-files` by `node scripts/audit-files.mjs` (npm script `audit:files`).

Excluded from this manifest: `knowledge/upstream/**` (the 525 verified upstream snapshot files across 16 sources). They are not hand-maintained here; they are inventoried per source and per git blob SHA-1 in `shared/source-lock.json` and verified by `node tools/cli.mjs verify` (`npm run verify`). No other tracked path is excluded; `docs/public` and `docs/internal` appear below as gitlink entries. Verification commands must start with `node`, `npm`, `git`, `bash` or `sh` (or exact `npm test`), must not be trivial version/help/true/echo probes, and must reference at least one existing repository path (`node --test` only existing `.test.mjs`; `node --check` exactly one existing file); `npm run audit:files` also rejects tracked files replaced by directories/symlinks (except uninitialized gitlink directories) and checks that tracked `knowledge/upstream/**` paths match `shared/source-lock.json` exactly.

| Path | Purpose | Verification |
| --- | --- | --- |
| `.claude-plugin/marketplace.json` | Claude plugin marketplace catalog entry for the blood-super-skills plugin. | `node --test tests/repo-file-integrity.test.mjs` |
| `.claude-plugin/plugin.json` | Claude plugin manifest with name, version 0.2.1, keywords and MCP metadata. | `node --test tests/governance.test.mjs` |
| `.editorconfig` | EditorConfig rules for UTF-8, LF newlines, spacing and indentation. | `node --test tests/governance.test.mjs` |
| `.gitattributes` | Git attributes marking text line endings and binary file extensions. | `node --test tests/governance.test.mjs` |
| `.github/ISSUE_TEMPLATE/issue.md` | Issue template with Contexto, Alcance, Entregables, Aceptación and Evidencia sections. | `node --test tests/governance.test.mjs` |
| `.github/pull_request_template.md` | Pull request template with summary, linked issue, docs and checklist sections. | `node --test tests/governance.test.mjs` |
| `.github/workflows/blood-sync.yml` | Scheduled GitHub Actions workflow syncing/healing knowledge, opening a review PR and dispatching checks plus best-effort auto-merge. | `node --test tests/automation-policy.test.mjs tests/repo-file-integrity.test.mjs` |
| `.github/workflows/ci.yml` | Integral CI matrix (Node 20/22/24 + macOS 22), coverage, package, docs and bench jobs with pinned actions. | `node --test tests/repo-policy.test.mjs` |
| `.github/workflows/pr-policy.yml` | Workflow enforcing PR title, issue link and branch topology with read-only permissions, including workflow_dispatch pr_number mode. | `node --test tests/repo-policy.test.mjs` |
| `.github/workflows/staging.yml` | Release-candidate gate workflow for the temporary staging branch running full checks and packaging. | `node --test tests/repo-policy.test.mjs` |
| `.github/workflows/sync-main-to-develop.yml` | Release-triggered workflow opening the main-to-develop back-merge pull request when main is ahead. | `node --test tests/repo-policy.test.mjs` |
| `.github/dependabot.yml` | Dependabot v2 configuration for grouped weekly npm and GitHub Actions updates. | `node --test tests/automation-policy.test.mjs` |
| `.github/workflows/monitor.yml` | Daily freshness monitor workflow running monitor --fail-on-stale, upstream core release check and staleness issues. | `node --test tests/automation-policy.test.mjs` |
| `.github/workflows/benchmark.yml` | Weekly benchmark workflow measuring latency and enforcing bench --check against the baseline. | `node --test tests/automation-policy.test.mjs` |
| `.github/workflows/docs.yml` | Public documentation audit and GitHub Pages build/deploy workflow (public submodule only). | `node --test tests/automation-policy.test.mjs` |
| `.github/workflows/codeql.yml` | CodeQL javascript-typescript security analysis workflow. | `node --test tests/automation-policy.test.mjs` |
| `.github/workflows/scorecard.yml` | OSSF Scorecard supply-chain security workflow publishing SARIF results. | `node --test tests/automation-policy.test.mjs` |
| `.github/workflows/dependency-review.yml` | Pull-request dependency review workflow failing on high-severity vulnerabilities. | `node --test tests/automation-policy.test.mjs` |
| `.github/workflows/release.yml` | Tag-triggered release workflow running the full gate and publishing tarball, checksums and SBOM. | `node --test tests/automation-policy.test.mjs` |
| `.github/workflows/publish-npm.yml` | Manual npm publish workflow with dry-run default, NPM_TOKEN guard and job-scoped OIDC permissions. | `node --test tests/automation-policy.test.mjs` |
| `.gitignore` | Git ignore rules for node_modules, coverage, reports, .bloodlang and logs. | `node --test tests/repo-file-integrity.test.mjs` |
| `.gitmodules` | Submodule definitions for docs/public (HTTPS) and docs/internal (SSH). | `node --test tests/repo-file-integrity.test.mjs` |
| `.mcp.json` | Claude plugin MCP server configuration launching mcp/server.mjs via CLAUDE_PLUGIN_ROOT. | `node --test tests/repo-file-integrity.test.mjs` |
| `AGENTS.md` | Contributor and agent working rules, architecture invariants, commands and governance workflow. | `node --test tests/governance.test.mjs` |
| `CHANGELOG.md` | Keep a Changelog history with Unreleased, 0.2.1, 0.2.0 (Added/Changed/Fixed/Security/Evidence/Limitations) and 0.1.0 sections. | `node --test tests/governance.test.mjs` |
| `CODEOWNERS` | Default and path-specific repository ownership rules for maintainers. | `node --test tests/governance.test.mjs` |
| `CONTRIBUTING.md` | Contribution guide with branch model, commits, verification gates and required warnings. | `node --test tests/governance.test.mjs` |
| `FILE-MANIFEST.md` | Auditable manifest of every tracked main-repo file outside knowledge/upstream with purpose and verification. | `node scripts/audit-files.mjs` |
| `LICENSE` | MIT license text for the skill and tooling in this repository. | `node --test tests/repo-file-integrity.test.mjs` |
| `README.md` | User-facing Spanish v0.2.1 overview: quick start, skills, knowledge pipeline, 5 observability pillars, verification, layout, CI/CD release model and honest limits. | `node --test tests/governance.test.mjs` |
| `SECURITY.md` | Vulnerability disclosure policy, supported 0.2.x versions, scope, 0.2.x security model and critical caveats (no internal finding tokens). | `node --test tests/governance.test.mjs` |
| `SUPPORT.md` | Support channels for bugs, usage questions and private vulnerability reports. | `node --test tests/governance.test.mjs` |
| `VERSION` | Single-line semantic version carrier (0.2.1) synchronized with package.json, plugin.json and knowledge/manifest.json bundleVersion. | `node --test tests/determinism.test.mjs` |
| `adapters/AGENTS.md` | Universal agent instruction block for OpenCode, Codex and compatible harnesses. | `node --test tests/repo-file-integrity.test.mjs` |
| `adapters/CLAUDE.md` | Claude Code instruction block pointing to the bloodlang skills and offline CLI. | `node --test tests/repo-file-integrity.test.mjs` |
| `adapters/claude-mcp.json` | Claude MCP server configuration template with __BLOOD_SKILL_ROOT__ install-time token. | `node --test tests/repo-file-integrity.test.mjs` |
| `adapters/codex-config.toml.snippet` | Codex MCP server configuration TOML snippet using __BLOOD_SKILL_ROOT__ install-time token. | `node --test tests/repo-file-integrity.test.mjs` |
| `adapters/commands/blood-sync.md` | Reusable blood-sync slash command instructions for updating the knowledge bundle. | `node --test tests/repo-file-integrity.test.mjs` |
| `adapters/cursor/bloodlang.mdc` | Cursor rule file routing Blood file edits to the bloodlang skill and CLI. | `node --test tests/repo-file-integrity.test.mjs` |
| `adapters/opencode-mcp.json` | OpenCode local MCP server configuration template for the bloodlang server. | `node --test tests/repo-file-integrity.test.mjs` |
| `docs/README.md` | Documentation federation guide describing public and internal submodules, clone/update policy and pinning. | `node --test tests/repo-file-integrity.test.mjs` |
| `docs/internal` | Git submodule gitlink pinning the private internal program documentation repository. | `node --test tests/docs-audit.test.mjs` |
| `docs/public` | Git submodule gitlink pinning the public product documentation repository. | `node --test tests/docs-audit.test.mjs` |
| `evals/baseline.json` | Schema 2 golden eval baseline with per-case recall@k and reciprocal rank metrics. | `node tools/cli.mjs eval --check` |
| `evals/baseline-holdout.json` | Schema 2 holdout eval baseline with per-case recall@k and reciprocal rank metrics. | `node tools/cli.mjs eval --check --holdout` |
| `evals/holdout.json` | Reserved routing + QA holdout set separated from golden by normalized Jaccard and duplicate checks. | `node tools/cli.mjs eval --check --holdout` |
| `evals/golden-qa.json` | Golden BM25 QA questions with scopes, required terms and top-k expectations. | `node tools/cli.mjs eval --check` |
| `evals/routing.json` | Deterministic router evaluation cases mapping tasks to expected skills. | `node tools/cli.mjs eval --check` |
| `install.sh` | Hardened offline installer/uninstaller managing six skill symlinks per harness, CLI link and MCP output. | `node --test tests/install-uninstall.test.mjs tests/install.test.mjs` |
| `knowledge/PROVENANCE.md` | Human-readable provenance report of ingested sources, tree SHAs, counts and live sources. | `node --test tests/repo-file-integrity.test.mjs` |
| `knowledge/_meta/advisories.json` | Captured GitHub security advisories for anomalyco/blood used by the bundle. | `node tools/cli.mjs verify` |
| `knowledge/_meta/releases.json` | Captured GitHub release metadata and notes including the pinned Blood v0.0.30 release. | `node tools/cli.mjs verify` |
| `knowledge/community/2026-12-30-ecosystem-sources-dossier.md` | Dated human research dossier mapping Blood ecosystem sources, advisories and projects. | `node tools/cli.mjs scan --strict` |
| `knowledge/manifest.json` | Bundle manifest recording version, generatedAt, bloodLatest, counts and per-source snapshots. | `node tools/cli.mjs validate` |
| `knowledge/search-index.json` | Deterministic generated BM25 section index committed for offline CLI and MCP search. | `node tools/cli.mjs index --check` |
| `mcp/build-index.mjs` | Deterministic BM25 index builder over knowledge and skills markdown sections. | `node --test tests/determinism.test.mjs` |
| `mcp/search.mjs` | Index loader with structural validation, tokenizer search, scopes and limits. | `node --test tests/contract-mcp.test.mjs tests/search-edge.test.mjs` |
| `mcp/server.mjs` | Zero-dependency JSON-RPC MCP server with five tools, strict validation and read allowlist jail. | `node --test tests/contract-mcp.test.mjs tests/read-allowlist.test.mjs` |
| `package.json` | Node package metadata, bin entries, scripts, files allowlist, engines >=20 and zero dependencies. | `node --test tests/coverage-gate.test.mjs tests/package.test.mjs` |
| `scripts/audit-docs.mjs` | Documentation federation auditor validating submodules, manifests, relative links and unfinished-marker prose. | `node --test tests/docs-audit.test.mjs` |
| `scripts/check-pr-policy.mjs` | Zero-dependency PR policy checker validating Conventional Commits titles, issue links and branch topology. | `node --test tests/pr-policy.test.mjs` |
| `scripts/check-upstream-release.mjs` | Compares the latest upstream Blood core release tag with manifest bloodLatest for monitor freshness. | `node --test tests/autonomy-sync.test.mjs` |
| `scripts/check-version.mjs` | Zero-dependency version/changelog/tag consistency checker for release gates. | `node --test tests/automation-policy.test.mjs` |
| `scripts/audit-files.mjs` | Root file manifest auditor validating git coverage, upstream lock coherence, regular-file lstat, exclusions and runnable verification commands. | `node --test tests/file-manifest.test.mjs` |
| `scripts/run-coverage.mjs` | Node built-in coverage gate runner enforcing baseline thresholds and instrumentation drift checks. | `node --test tests/coverage-gate.test.mjs` |
| `shared/bench-baseline.json` | Anti-regression latency budget baseline for search, route, index load and MCP message benches. | `node --test tests/observability.test.mjs` |
| `shared/guide-topics.json` | Canonical mapping of blood guide topic slugs to titles used by CLI, MCP and validation. | `node --test tests/contract-cli.test.mjs` |
| `shared/quality-baseline.json` | Measured coverage baseline with include/exclude lists, instrumented files and thresholds. | `node --test tests/coverage-gate.test.mjs` |
| `shared/routing.json` | Single source of truth keyword rules and default skill for deterministic task routing. | `node --test tests/router-edge.test.mjs` |
| `shared/scan-allowlist.json` | Versioned SHA-pinned triage allowlist for benign scanner findings in knowledge files. | `node tools/cli.mjs scan --strict` |
| `shared/source-lock.json` | Per-source tree SHA and per-file git blob SHA-1 lock for all ingested upstream snapshots. | `node tools/cli.mjs verify` |
| `shared/sources.json` | Registry of ingested and provenance-only Blood ecosystem sources with repos, branches and licenses. | `node tools/cli.mjs verify` |
| `skills/bloodlang-cli/SKILL.md` | Domain skill for Blood CLI, toolchain, package manifests, editors and package distribution. | `node --test tests/skill.test.mjs` |
| `skills/bloodlang-compiler/SKILL.md` | Domain skill for working on the anomalyco/blood compiler, std, pkg, tools and releases. | `node --test tests/skill.test.mjs` |
| `skills/bloodlang-ecosystem/SKILL.md` | Domain skill for Bloodshot, Switchblade, Bleed, Blood Web, Thorn and ecosystem projects. | `node --test tests/skill.test.mjs` |
| `skills/bloodlang-language/SKILL.md` | Domain skill for Blood language syntax, ownership, effects, concurrency and FFI. | `node --test tests/skill.test.mjs` |
| `skills/bloodlang-verify/SKILL.md` | Domain skill for Blood testing, model checking, fuzzing and security verification. | `node --test tests/skill.test.mjs` |
| `skills/bloodlang/SKILL.es.md` | Spanish entry router skill redirecting to the canonical English bloodlang skills. | `node --test tests/skill.test.mjs` |
| `skills/bloodlang/SKILL.md` | Primary BloodLang SuperSkill router with retrieval protocol, routing table and caveats. | `node --test tests/skill.test.mjs` |
| `tests/automation-policy.test.mjs` | Policy and fixture tests for automation, security, release workflows and check-version. | `node --test tests/automation-policy.test.mjs` |
| `tests/autonomy-sync.test.mjs` | Tests for core release filtering/pagination, scan allowlist auto-heal and upstream release freshness check. | `node --test tests/autonomy-sync.test.mjs` |
| `tests/contract-cli.test.mjs` | Contract tests for CLI commands, bounds, flags, help, status, index, validate and route. | `node --test tests/contract-cli.test.mjs` |
| `tests/contract-mcp.test.mjs` | Contract tests for MCP JSON-RPC validation, tool schemas, read jail and limits. | `node --test tests/contract-mcp.test.mjs` |
| `tests/coverage-gate.test.mjs` | Tests for coverage gate baseline consistency, thresholds, exclusions and fail-closed behavior. | `node --test tests/coverage-gate.test.mjs` |
| `tests/determinism.test.mjs` | Determinism tests for index rebuild, manifest/lock coherence, evals and stable outputs. | `node --test tests/determinism.test.mjs` |
| `tests/doctor.test.mjs` | Tests for doctor checks, HOME harness detection, deterministic JSON, failures and flags. | `node --test tests/doctor.test.mjs` |
| `tests/docs-audit.test.mjs` | Fixture and real-repo tests for the docs federation auditor and manifest parser. | `node --test tests/docs-audit.test.mjs` |
| `tests/eval-harness.test.mjs` | Tests for eval metrics, baseline schema validation, holdout handling and override rules. | `node --test tests/eval-harness.test.mjs` |
| `tests/eval-pipe.test.mjs` | Regression tests proving large piped eval --json output flushes completely on all paths. | `node --test tests/eval-pipe.test.mjs` |
| `tests/file-manifest.test.mjs` | Tests for FILE-MANIFEST coverage, ghost, missing, duplicate and unusable rows plus audit CLI. | `node --test tests/file-manifest.test.mjs` |
| `tests/fixtures/coverage-gate/sample.test.mjs` | Tiny fixture test file used by coverage-gate tests to measure fixture source coverage. | `node --test tests/fixtures/coverage-gate/sample.test.mjs` |
| `tests/fixtures/coverage-gate/src.mjs` | Tiny fixture module with covered and never-called functions for coverage gate tests. | `node --test tests/coverage-gate.test.mjs` |
| `tests/governance.test.mjs` | Governance tests for required files, templates, warnings, versions, links and secrets. | `node --test tests/governance.test.mjs` |
| `tests/install.test.mjs` | Hardening tests for install.sh help, flags, all harnesses, XDG/BIN env and preservation. | `node --test tests/install.test.mjs` |
| `tests/install-uninstall.test.mjs` | End-to-end temp-HOME tests for install.sh install, uninstall, idempotence and preservation. | `node --test tests/install-uninstall.test.mjs` |
| `tests/observability.test.mjs` | Tests for tracing, metrics, redaction, monitor, bench, report, trace and CLI integration. | `node --test tests/observability.test.mjs` |
| `tests/package.test.mjs` | Real npm pack/extract smoke test for tarball completeness, exclusions and packaged CLI/MCP. | `node --test tests/package.test.mjs` |
| `tests/pipeline.test.mjs` | Tests for fail-fast pipeline steps, registry, tracing linkage and CLI pipeline behavior. | `node --test tests/pipeline.test.mjs` |
| `tests/provenance.test.mjs` | Tests for provenance SHA verification, tamper/missing/extra/symlink detection and coherence. | `node --test tests/provenance.test.mjs` |
| `tests/read-allowlist.test.mjs` | MCP/CLI read allowlist, symlink jail bypasses, bounds and help/sync/mcp flag tests. | `node --test tests/read-allowlist.test.mjs` |
| `tests/register-mcp.test.mjs` | Tests for register-mcp four harnesses, backups, dry-run, JSONC/TOML and malformed configs. | `node --test tests/register-mcp.test.mjs` |
| `tests/pr-policy.test.mjs` | Fixture and API tests for the PR policy checker accepting valid branch flows and rejecting violations. | `node --test tests/pr-policy.test.mjs` |
| `tests/repo-file-integrity.test.mjs` | Tests for LICENSE, .gitignore, workflow YAML/triggers/scripts, .gitmodules, adapters, PROVENANCE and entrypoint integrity. | `node --test tests/repo-file-integrity.test.mjs` |
| `tests/repo-policy.test.mjs` | Static and parsed YAML policy tests over every workflow file covering triggers, permissions, concurrency and pins. | `node --test tests/repo-policy.test.mjs` |
| `tests/router-edge.test.mjs` | Edge tests for deterministic keyword router boundaries and defaults. | `node --test tests/router-edge.test.mjs` |
| `tests/scan.test.mjs` | Tests for every scan rule, SHA-pinned allowlist freshness, strict mode and scan CLI. | `node --test tests/scan.test.mjs` |
| `tests/search-edge.test.mjs` | Edge tests for tokenizer, index validation and scoped BM25 search behavior. | `node --test tests/search-edge.test.mjs` |
| `tests/skill.test.mjs` | Tests for bundle provenance, canonical docs, skill frontmatter, routing evals and MCP. | `node --test tests/skill.test.mjs` |
| `tests/skills-content.test.mjs` | Tests for skill warnings/untrusted rule, guide registry, routing datasets and golden/holdout separation. | `node --test tests/skills-content.test.mjs` |
| `tests/smoke-mcp.test.mjs` | Tests for smoke stdout purity parser, full handshake, stray stdout/stderr and timeout failures. | `node --test tests/smoke-mcp.test.mjs` |
| `tools/cli.mjs` | Zero-dependency CLI dispatching status, search, allowlisted read, doctor, verify, scan, eval and observability. | `node --test tests/contract-cli.test.mjs tests/doctor.test.mjs tests/read-allowlist.test.mjs` |
| `tools/evals.mjs` | Deterministic eval harness computing routing/golden metrics and validating baselines. | `node --test tests/eval-harness.test.mjs` |
| `tools/ingest.mjs` | Upstream sync that downloads sources, verifies blob SHAs, filters core vX.Y.Z releases and regenerates lock, manifest and provenance. | `node --test tests/autonomy-sync.test.mjs tests/repo-file-integrity.test.mjs` |
| `tools/lib.mjs` | Shared utilities for paths, read allowlist realpath jail, frontmatter, tokenization, git blob SHA and fetching. | `node --test tests/search-edge.test.mjs tests/read-allowlist.test.mjs` |
| `tools/lib/observability.mjs` | Observability core for runs, spans, JSONL traces, metrics, redaction and sanitization. | `node --test tests/observability.test.mjs` |
| `tools/observability/bench.mjs` | Latency benchmark harness with p50/p95 metrics and anti-regression baseline checks. | `node --test tests/observability.test.mjs` |
| `tools/observability/checks.mjs` | Shared bundle validation, provenance integration, index freshness and eval bundle checks. | `node --test tests/determinism.test.mjs tests/provenance.test.mjs` |
| `tools/observability/monitor.mjs` | Seven-check deterministic health monitor over bundle, lock, skills, routing, guides, index and freshness. | `node --test tests/observability.test.mjs` |
| `tools/observability/pipeline.mjs` | Ordered fail-fast pipeline with step registry, tracing and child run lineage. | `node --test tests/pipeline.test.mjs tests/observability.test.mjs` |
| `tools/observability/report.mjs` | Deterministic health report writer producing health.json and health.md under a report directory. | `node --test tests/observability.test.mjs` |
| `tools/observability/trace.mjs` | Trace reader listing runs and validating JSONL span records and malformed lines. | `node --test tests/observability.test.mjs` |
| `tools/provenance.mjs` | Full provenance verifier for per-file git blob SHA-1, top-level upstream entries, safe source ids, metadata arrays and lock/source/manifest coherence. | `node --test tests/provenance.test.mjs` |
| `tools/register-mcp.mjs` | Idempotent MCP registration helper for OpenCode, Codex, Claude and Cursor with backups and dry-run. | `node --test tests/register-mcp.test.mjs` |
| `tools/scan.mjs` | Untrusted-content scanner with normalized injection/homoglyph matching, global secret redaction, remote-exec/continuation rules, fail-closed roots and SHA allowlist. | `node --test tests/scan.test.mjs` |
| `tools/sync-heal.mjs` | Auto-heals shared/scan-allowlist.json by re-pinning existing findings and removing obsolete entries without auto-allowing new findings. | `node --test tests/autonomy-sync.test.mjs` |
| `tools/smoke-mcp.mjs` | Real stdio smoke test with full handshake, strict stdout purity, empty stderr and clean close checks. | `node --test tests/smoke-mcp.test.mjs` |
