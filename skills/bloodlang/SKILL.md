---
name: bloodlang
description: >-
  BloodLang/Blood programming language super-skill router (anomalyco/blood, blood-lang.org, .blood files, package.blood/workspace.blood, blood CLI, Blood framework ecosystem: Bloodshot, Switchblade, Bleed, Blood Web, Thorn). Use for ANY Blood/BloodLang task: writing or reviewing .blood code, ownership/effects/concurrency, blood test/check/build/pkg/guide/map, LSP/editors, compiler or std/pkg work, security/crypto/TLS verification, or Blood apps/ecosystem. Router entry point for OpenCode, Claude Code, Codex, Cursor and any Agent Skills/MCP client. Úsala para cualquier tarea de Blood/BloodLang en español o inglés.
metadata:
  stack: bloodlang
  upstream: https://github.com/anomalyco/blood
  knowledge_bundle: "0.1.0"
  blood_pinned: "v0.0.28"
  updated: "2026-12-30"
---

# BloodLang SuperSkill — router

You are operating with a **version-pinned, provenance-tracked knowledge bundle** for
[Blood](https://blood-lang.org) (`anomalyco/blood`), "a stupidly fast language for
building anything": memory-safe, no GC, typed effects, refinement types, built-in
verification, native + WebAssembly, self-hosting compiler.

> **Pre-alpha contract (read first).** Blood changes without backward compatibility
> before 1.0. The ownership checker has known gaps; `std.crypto`, BLAKE3, `pkg/bls`,
> `pkg/jwt`, `pkg/kzg`, `pkg/merkle`, `pkg/secp256k1`, `pkg/tls` and `pkg/http/tls`
> are **unaudited — never use them in production**. Always confirm the bundled
> version with `bloodlang status` and, when a Blood toolchain exists,
> `blood --version`. If the user's project pins a different compiler
> (`toolchain: "X.Y.Z"` in `workspace.blood`/`package.blood`), the project pin wins
> over this bundle.

## 0. How to access the knowledge (fastest first)

The bundle root is the `blood-super-skill/` directory that contains this skill
(`skills/bloodlang/SKILL.md` → root is two levels up).

1. **MCP tools (preferred when registered):** `bloodlang_search`, `bloodlang_read`,
   `bloodlang_guide`, `bloodlang_route`, `bloodlang_status`. The server is
   `mcp/server.mjs` (zero-dependency Node ≥20, stdio JSON-RPC).
2. **CLI (works in every agent, no MCP needed):**
   ```sh
   bloodlang status
   bloodlang search "ownership view clone" --scope guide
   bloodlang guide ownership          # official blood guide card
   bloodlang read knowledge/upstream/blood-core/skills/blood/SKILL.md
   bloodlang route "the task text"
   bloodlang validate                 # bundle integrity + index freshness
   ```
   If `bloodlang` is not on PATH: `node <blood-super-skill>/tools/cli.mjs …`.
3. **Direct files:** canonical upstream docs live under
   `knowledge/upstream/<source-id>/…`; the full source/provenance registry is
   `shared/sources.json`, pins are in `shared/source-lock.json`, and the human
   provenance report is `knowledge/PROVENANCE.md`.

**Retrieval protocol for every Blood question:**

1. `bloodlang_route` (or the table below) → load exactly one domain skill.
2. Search with the narrowest scope (`guide` for language, `pkg` for std/pkg,
   `compiler` for repo work, `ecosystem` for satellites).
3. `bloodlang_read` the top 1–3 documents before answering version-sensitive
   questions. Prefer official `docs/guide`, the official `skills/blood/SKILL.md`,
   and package READMEs over community articles.
4. If the answer depends on exact signatures, run `blood map`/`blood show` in the
   user's checkout when the compiler is installed; the bundle is a snapshot, the
   local toolchain is the live truth.
5. Cite the source path/URL. If the bundle and a newer upstream differ, say so and
   point to the upstream URL; do not silently invent APIs.

## 1. Route to exactly one domain skill

| Task signal | Skill |
| --- | --- |
| Learning/writing `.blood`: syntax, ownership/borrows/views, effects/`needs/fails/provide`, bytes/strings, generics/traits, match/closures, concurrency, FFI/WASM, UI/TUI, perf/SIMD, style/naming, traps, upgrading | **`bloodlang-language`** |
| `blood` CLI verbs, `package.blood`/`workspace.blood`, `blood pkg`/toolchains/cache, install (sh/ps1/Homebrew/AUR/Thorn), `blood lsp`, VS Code/Zed/Neovim/Sublime/Tree-sitter, migrations | **`bloodlang-cli`** |
| Working **on** `anomalyco/blood` itself: compiler/std/pkg/apps/tools changes, `blood-dev`, bootstrap/stage2, invariants, CI workflows, releases, ratchets, issue/PR policy, architecture | **`bloodlang-compiler`** |
| Tests, property/model checking, `pkg/verify`, fuzzing, constant-time/TLS/crypto audits, security advisories, vulnerability reporting, safety boundaries | **`bloodlang-verify`** |
| Bloodshot, Switchblade, Bleed, Blood Web, Thorn/Thorn-packages, bpack, casket, blood-benchmarks, blood-watch, blood-discord-bot, tree-sitter grammar, community indexes/awesome lists, choosing third-party Blood projects | **`bloodlang-ecosystem`** |

If two skills overlap, load the one that owns the main artifact: a `.blood` source
file → `bloodlang-language`; a `package.blood`/tooling problem → `bloodlang-cli`;
code under `compiler/` → `bloodlang-compiler`; a test/security gate →
`bloodlang-verify`; a satellite repo → `bloodlang-ecosystem`.

## 2. Universal agent rules (all harnesses)

- **Inner loop:** edit → `blood test -k …`; finish gate → `blood check` +
  `blood lint` (+ `blood build` for binaries). `check`/`test`/`build` never edit
  files. After edits, run the smallest relevant test; do not claim success without
  command output.
- **No outside PRs** to `anomalyco/blood`: upstream closes external PRs. For
  upstream bugs, produce a minimal issue report (version, OS/arch, reproducer,
  expected vs actual) per `CONTRIBUTING.md`; never paste patches into issues.
- **Honest capability boundaries:** `allow_ffi: true` is trusted native code, not a
  sandbox; `requires/ensures` are runtime contracts, not proofs; Windows is
  experimental; `pkg/tls`/crypto are unaudited; the ownership checker has known
  gaps — phrase these as limits, not guarantees.
- **Determinism:** this skill never calls an LLM to "distill" upstream docs at
  runtime. The bundle is a verified snapshot (git-blob SHA-1 per file). Updates
  happen through `node tools/cli.mjs sync` locally or the CI workflow, which opens a
  reviewable PR. Do not hand-edit `knowledge/upstream/`.
- **Offline-first:** all search/read/route/status tools work with no network and no
  Blood compiler installed. Only `sync` and actual Blood compilation need network /
  a toolchain.

## 3. Keeping the skill alive

- `bloodlang status` shows pinned Blood release, snapshot time and index stats.
- CI: `.github/workflows/blood-sync.yml` polls upstream on a schedule and on
  `workflow_dispatch`/`repository_dispatch`, runs sync + tests + determinism check,
  and opens a PR with the new lock/manifest/index. See
  `docs/public/architecture/ARCHITECTURE.md` and `docs/public/guides/PUBLISHING.md`.
- If the user asks to update now: run `node tools/cli.mjs sync`, then
  `npm test && node tools/cli.mjs validate`, review `shared/source-lock.json`, and
  commit. Never skip the index rebuild.

## 4. For Spanish-speaking agents / Agentes en español

Blood y toda su documentación oficial están en inglés (con README oficial en chino
simplificado/tradicional); esta skill y el dossier del ecosistema incluyen
explicaciones en español. Responde en español cuando el usuario escriba en español,
conservando verbos, nombres de paquetes y códigos de diagnóstico en su forma exacta
en inglés. El dossier completo de fuentes está en
`knowledge/community/2026-12-30-ecosystem-sources-dossier.md`.