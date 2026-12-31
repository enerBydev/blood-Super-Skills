# Changelog

## 0.1.0 — 2026-12-30

- Initial BloodLang SuperSkill: router + 5 domain skills + Spanish router.
- Verified knowledge bundle: 16 ingested sources, 482 files, Blood v0.0.28, 10 releases, 28 advisories.
- Zero-dependency BM25 index (471 docs / ~2.48k sections), CLI `bloodlang` and MCP server with 5 tools.
- Deterministic router (`shared/routing.json`) with 24 routing + 20 golden-QA evals passing; 18 node:test cases.
- Universal installer (OpenCode/Claude/Codex/Cursor/generic), MCP config adapters, Claude plugin manifest.
- CI: `ci.yml` and scheduled `blood-sync.yml` auto-update PR workflow.
