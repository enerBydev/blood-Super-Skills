# AGENTS.md — working on blood-super-skill

This repository is itself an Agent Skill pack. Follow these rules when changing it.

## Quick commands

```sh
node tools/cli.mjs status      # bundle state
node tools/cli.mjs validate    # skills + lock + index freshness
node tools/cli.mjs eval        # routing + golden QA
npm test                       # full node:test suite
node tools/cli.mjs sync        # re-ingest upstream (network; updates knowledge/)
node tools/cli.mjs index       # rebuild knowledge/search-index.json
npm run docs:audit             # docs federation audit (public + internal if initialized)
npm run docs:audit:public      # public docs only
npm run docs:audit:internal    # require both public and internal docs
```

## Architecture rules

- `shared/sources.json` is the only place to register upstream sources. `knowledge/upstream/` is generated — never hand-edit it.
- Every ingested blob must match its GitHub git-sha1; do not weaken that check.
- The BM25 index must stay deterministic: no timestamps inside indexed sections; rebuild and commit `knowledge/search-index.json` after knowledge changes (`index --check` in CI).
- Skills are thin routing/procedure layers; upstream truth stays in `knowledge/`. Avoid copying large upstream passages into `skills/` (drift). Link to bundle paths instead.
- Zero runtime dependencies (Node >=20 stdlib only). Dev/test uses the built-in test runner.
- Keep the MCP server stdout protocol-only; logs go to stderr.
- Docs are federated as git submodules: product docs in `docs/public` (public) and program docs in `docs/internal` (private). See `docs/README.md` for classification, initialization and pin-by-commit updates. Docs changes are committed in the docs repository first, update that repo's `FILE-MANIFEST.md`, then pin the new commit in this repository; run `npm run docs:audit` after any docs change.

## Adding a source

1. Add an entry to `shared/sources.json` (`ingest: true` for docs repos, otherwise provenance-only).
2. Run `node tools/cli.mjs sync`.
3. If it is a new domain, add/adjust a skill and `shared/routing.json` + `evals/routing.json`.
4. Add golden QA terms when the source answers a recurring question.
5. Run `npm test && node tools/cli.mjs validate && node tools/cli.mjs eval`.

## Releasing the skill

Bump `VERSION` + `package.json` + `.claude-plugin/plugin.json`, update `CHANGELOG.md`, then follow `docs/public/guides/PUBLISHING.md` (initialize the public docs submodule with `git submodule update --init docs/public` first).