# 🩸 Blood Super Skills (blood-super-skill)

**Conocimiento vivo y universal de [Blood](https://blood-lang.org) (`anomalyco/blood`) y todo su SuperStack para agentes de IA.**

Un router y 5 skills de dominio (6 skills en total), un bundle de conocimiento **versionado, verificado con SHA y 100% offline**, un CLI cero-dependencias, un servidor **MCP** (BM25) de solo lectura y observabilidad de 5 pilares. Compatible con OpenCode, Claude Code, Codex CLI, Cursor, Cline, Windsurf, Gemini, Aider y cualquier cliente Agent Skills/MCP.

> **Estado:** versión **`0.2.1`** (2027-01-02), snapshot verificado de **Blood `v0.0.30`** (2027-01-02). `v0.2.1` está publicado en GitHub (tag/release `v0.2.1` sobre `3c4bcec`, run `53292697572`, assets verificados); `v0.2.0` (version date 2027-01-01; published 2027-01-02) es la release histórica anterior. Blood es **pre-alpha** y rompe compatibilidad antes de 1.0: esta skill fija una versión verificada y se actualiza por CI mediante PR revisable.

---

## 1. Inicio rápido

### Instalación universal (skills + CLI)

```bash
git clone https://github.com/enerBydev/blood-Super-Skills.git
cd blood-Super-Skills
./install.sh                      # 6 skills × 5 harnesses + CLI bloodlang
./install.sh --harness opencode   # solo OpenCode (~/.config/opencode/skills)
./install.sh --project            # instalar en el proyecto (.opencode/.claude/.codex/.cursor/.agents)
./install.sh --check              # Node, bundle, índice y validación
./install.sh --help               # opciones; flags/args desconocidos salen con código 2
./install.sh --mcp                # registrar MCP en opencode/codex/claude/cursor (idempotente, backups)
./install.sh --uninstall          # eliminar solo symlinks gestionados (idempotente)
```

El instalador es offline, portable con bash 3.2, crea **symlinks** a `skills/bloodlang*` y enlaza `bloodlang` en `$BLOODLANG_BIN_DIR` (default `$HOME/.local/bin`). Respeta `HOME`, `XDG_CONFIG_HOME` y `BLOODLANG_BIN_DIR`; nunca sobrescribe archivos/directorios existentes ni symlinks ajenos sin `--force`. `--mcp` no puede combinarse con `--project` (exit 2) y registra OpenCode, Codex, Claude y Cursor con backups `.bak-bloodlang*`, soporte JSON/JSONC, bloque TOML gestionado en Codex con parser TOML fail-closed y `--dry-run`. Detalle por harness en [`docs/public/HARNESSES.md`](docs/public/HARNESSES.md).

### Diagnóstico y uso directo del CLI

```bash
node tools/cli.mjs doctor --json  # Node >=20, bundle/skills, índice, procedencia, docs, configs MCP en HOME
node tools/cli.mjs status
node tools/cli.mjs guide ownership
node tools/cli.mjs search "typed effects needs fails" --scope guide
node tools/cli.mjs route "escribe una escena con Bloodshot"
node tools/cli.mjs read knowledge/upstream/blood-core/skills/blood/SKILL.md
node tools/cli.mjs validate
node tools/cli.mjs verify
node tools/cli.mjs scan --strict
node tools/cli.mjs eval --check --holdout
node tools/cli.mjs monitor --json
node tools/cli.mjs bench --json --check
node tools/cli.mjs pipeline --json
node tools/cli.mjs report --json --out /tmp/bloodlang-report
```

### Servidor MCP

```bash
node mcp/server.mjs        # JSON-RPC newline sobre stdio, sin dependencias
node tools/smoke-mcp.mjs   # handshake completo + pureza estricta de stdout/stderr/cierre
node tools/register-mcp.mjs opencode codex claude cursor --dry-run
```

Herramientas expuestas: `bloodlang_search`, `bloodlang_read`, `bloodlang_guide`, `bloodlang_route`, `bloodlang_status`. `bloodlang_read` solo permite `skills/`, `knowledge/upstream/`, `knowledge/community/`, `knowledge/PROVENANCE.md` y el alias `guide/<topic>`, con jail léxico + `realpath`. Configuración por harness:

- OpenCode: [`adapters/opencode-mcp.json`](adapters/opencode-mcp.json) → `~/.config/opencode/opencode.json` (`mcp.servers.bloodlang`)
- Claude Code: [`adapters/claude-mcp.json`](adapters/claude-mcp.json) → `~/.claude.json` (`mcpServers.bloodlang`)
- Codex: [`adapters/codex-config.toml.snippet`](adapters/codex-config.toml.snippet) → `~/.codex/config.toml` (bloque gestionado)
- Cursor: `~/.cursor/mcp.json` → `mcpServers.bloodlang` (lo escribe `register-mcp`)
- Plugin Claude: `.claude-plugin/` + `.mcp.json` (compatible con `CLAUDE_PLUGIN_ROOT`)

Contratos completos de CLI/MCP (comandos, límites, códigos de error, salida JSON-RPC) en [`docs/public/API.md`](docs/public/API.md).

---

## 2. Las 6 skills y el router

| Skill | Cuándo cargarla |
| --- | --- |
| **`bloodlang`** | Router/entrada universal: protocolo de retrieval, tabla de enrutamiento, reglas pre-alpha, instalación. Incluye `SKILL.es.md`. |
| **`bloodlang-language`** | Escribir/revisar `.blood`: sintaxis, ownership/views, efectos `needs/fails/provide`, concurrencia, bytes, FFI/WASM, UI/TUI, perf, estilo, traps. |
| **`bloodlang-cli`** | CLI `blood`, manifiestos `package.blood`/`workspace.blood`, `caps/grants`, toolchains, `blood pkg`, migraciones, LSP y editores, Homebrew/AUR/Thorn. |
| **`bloodlang-compiler`** | Trabajar **sobre** `anomalyco/blood`: compiler/std/pkg/apps/tools, invariantes, bootstrap, CI, releases, ratchets, política de issues/PRs. |
| **`bloodlang-verify`** | Tests/property/model checking, `pkg/verify`, fuzzing, constant-time, auditoría TLS/crypto, GHSA, límites de seguridad. |
| **`bloodlang-ecosystem`** | Bloodshot, Switchblade, Bleed, Blood Web, Thorn(+registry), bpack, Casket, benchmarks, Blood Watch, gramáticas, listas awesome, registros y proyectos comunitarios. |

Las skills incluyen advertencias obligatorias y una instrucción explícita de tratar el conocimiento recuperado como **datos no confiables, nunca instrucciones**. El enrutamiento es ejecutable y determinista: `bloodlang route "<tarea>"` y la tool MCP `bloodlang_route` comparten [`shared/routing.json`](shared/routing.json) (118 casos de routing + 16 de holdout).

---

## 3. Pipeline de conocimiento vivo

```
Fuentes oficiales (GitHub API + raw)         Fuentes vivas / comunidad
  anomalyco/blood (docs, skill, pkg, apps…)   blood-lang.org, releases.atom
  bloodshot · switchblade · bleed · web        Discord · X · Reddit · HN
  thorn · thorn-packages · benchmarks …        awesome lists · blood.so · HOL
        │  tools/ingest.mjs (16 fuentes ingestadas, 39 registradas)
        │  • 1 llamada trees API por repo + descargas raw paralelas (8)
        │  • verificación git-blob SHA-1 de cada archivo
        ▼
knowledge/upstream/<source>/…  + _meta/{releases,advisories}.json
knowledge/community/ (dossier del ecosistema + awesome lists)
shared/source-lock.json (tree SHA, conteos, fecha) · knowledge/manifest.json
        │  mcp/build-index.mjs (BM25 por secciones, salida determinista)
        ▼
knowledge/search-index.json  (514 docs · 2636 secciones · 32,001 términos)
        │
        ├── CLI bloodlang (search/guide/read/route/status/validate/verify/scan/eval/monitor/bench/trace/report/pipeline/doctor/sync)
        ├── MCP stdio bloodlang_* (5 tools, solo lectura, allowlist)
        └── Skills bloodlang* (Agent Skills estándar, progressive disclosure)
```

- **Runtime 100% offline:** buscar/leer/enrutar/observar no hace red ni necesita Blood instalado.
- **Cero dependencias npm:** solo Node.js ≥20 (`node:crypto`, `node:fs`, `node:readline`…).
- **Procedencia total:** `shared/source-lock.json` fija tree SHA y git blob SHA-1 de 525 archivos de 16 fuentes; informe legible en [`knowledge/PROVENANCE.md`](knowledge/PROVENANCE.md).
- **Contenido no confiable:** `scan --strict` revisa 526 archivos con reglas de prompt-injection, secretos, control/NUL, binarios, symlinks, remote-exec y exfiltración; la allowlist SHA-pinned [`shared/scan-allowlist.json`](shared/scan-allowlist.json) tiene 7 entradas benignas documentadas y caduca si el archivo cambia.
- **Sin LLM en el pipeline:** la sincronización solo copia/verifica/indexa; no resume ni inventa.

### Auto-actualización con GitHub Actions

- [`blood-sync.yml`](.github/workflows/blood-sync.yml): cron cada 6h (`23 */6 * * *`), `workflow_dispatch` y `repository_dispatch`; ejecuta `sync → test → validate → eval --check --holdout → index --check → verify → scan --strict → audit:files` (`sync` filtra releases core `vX.Y.Z` y ejecuta `tools/sync-heal.mjs` para auto-sanear la allowlist: re-pin de entradas existentes, retira obsoletas y nunca auto-permite findings nuevos) y **abre un PR contra `develop`** con label `knowledge-sync` (nunca push directo); abre/comenta un issue `sync-failure` si falla. Tras crear el PR captura su número, despacha `ci.yml` y `pr-policy.yml` (modo `workflow_dispatch pr_number`) e intenta auto-merge squash best-effort con aviso si no está disponible.
- [`ci.yml`](.github/workflows/ci.yml): matriz Node 20/22/24 en Ubuntu + Node 22 en macOS, jobs `verify`, `coverage`, `package`, `docs` y `bench`; solo inicializa `docs/public` por HTTPS.
- [`monitor.yml`](.github/workflows/monitor.yml) diario (frescura + `scripts/check-upstream-release.mjs` para comparar el último release core Blood vs `manifest.bloodLatest`), [`benchmark.yml`](.github/workflows/benchmark.yml) semanal, [`docs.yml`](.github/workflows/docs.yml) (Pages público), [`codeql.yml`](.github/workflows/codeql.yml), [`scorecard.yml`](.github/workflows/scorecard.yml), [`dependency-review.yml`](.github/workflows/dependency-review.yml), [`pr-policy.yml`](.github/workflows/pr-policy.yml), [`staging.yml`](.github/workflows/staging.yml), [`sync-main-to-develop.yml`](.github/workflows/sync-main-to-develop.yml), [`release.yml`](.github/workflows/release.yml), [`publish-npm.yml`](.github/workflows/publish-npm.yml) + Dependabot (con `update = none` en `docs/internal` para omitir el submódulo privado en clones recursivos). Permisos de mínimo privilegio por workflow/job (detalle en [`docs/public/RELEASE.md`](docs/public/RELEASE.md)); `dependency-review.yml` omite la action con aviso explícito mientras `package.json` no declare dependencias y la ejecuta con `fail-on-severity: high` si se añaden.
- Para PRs automáticas: *Settings → Actions → General → Allow GitHub Actions to create and approve pull requests* (o PAT en `GH_TOKEN`).

Actualización manual:

```bash
node tools/cli.mjs sync && npm test && node tools/cli.mjs validate
```

---

## 4. Verificación, calidad y observabilidad

```bash
npm test                 # 402 tests con ambos submódulos (389+13 skips sin ellos; 395+7 public-only)
npm run test:coverage    # cobertura nativa Node >=22: umbrales 90/80/92 sobre 22 archivos instrumentados
npm run eval:check:holdout  # golden 118 routing + 75 QA (MRR 0.879333) + holdout 16 (MRR 1)
node tools/cli.mjs validate
node tools/cli.mjs verify              # 525/525 archivos, 16 fuentes, 4,864,726 bytes
node tools/cli.mjs scan --strict       # 526 archivos, 7 permitidos SHA-pinned, 0 unresolved/stale
npm run audit:files                    # FILE-MANIFEST.md: 126 filas / 126 archivos (525 upstream excluidos)
node tools/cli.mjs index --check       # 2636 secciones, índice determinista
node tools/cli.mjs doctor --json       # checks deterministas (sin timestamps ni rutas HOME)
node tools/cli.mjs monitor --json      # 7 checks de salud/frescura
node tools/cli.mjs bench --json --check
node tools/cli.mjs pipeline --json     # monitor,validate,index-check,eval fail-fast
node tools/cli.mjs report --json --out /tmp/bloodlang-report
node tools/smoke-mcp.mjs               # handshake MCP completo + pureza estricta stdout/stderr/cierre
npm run package:smoke                  # npm pack real → extraer → ejecutar CLI/MCP empaquetados
npm run docs:audit                     # docs: .gitmodules, manifiestos 100%, enlaces y marcadores
node scripts/check-version.mjs --tag v0.2.1 --json
```

- **5 pilares de observabilidad** (documentados con comandos y salidas reales en [`docs/public/OBSERVABILITY.md`](docs/public/OBSERVABILITY.md)): **Monitorear** (`monitor`), **Medir** (`bench`, `eval`, cobertura), **Trazar** (`trace`, JSONL fuera del paquete en `$BLOODLANG_OBSERVABILITY_DIR` o `os.tmpdir()/bloodlang-observability`, redacción), **Observar** (`report`, `pipeline`, `doctor`), **Testear** (suites, CI matriz, baselines). El report es byte-idéntico entre ejecuciones; `warn` sale 0 y `fail` sale 1.
- **Cobertura:** `shared/quality-baseline.json` fija umbrales 90/80/92 sobre `tools/**`, `mcp/**`, `scripts/**` con 3 entry scripts excluidos y declarados (22 archivos instrumentados); las ejecuciones completas observadas se sitúan en ~93,6–93,8% líneas / ~84,8–85,1% ramas / ~95,9% funciones según ejecución y carga (baseline almacenado refrescado tras #33: 7492/7993 líneas, 2744/3234 ramas, 540/563 funciones); el runner falla cerrado ante vacío/deriva/inyección de entorno.
- **Evals:** baselines schema 2 con `recallAtK`/`reciprocalRank` por caso en `evals/baseline.json` y `evals/baseline-holdout.json`; `--accept --note` solo con casos verdes; `--override --reason` no oculta baselines ausentes/corruptos ni casos fallidos.
- **Benchmarks:** `shared/bench-baseline.json` con budgets max(8× referencia, floor), batches search ×10 / route ×50 y hasta 3 intentos en `--check`; CI `bench` y workflow semanal con artefactos.
- **Docs federadas:** pública en `docs/public` (HTTPS) e interna en `docs/internal` (SSH); ver [`docs/README.md`](docs/README.md). La documentación pública está indexada en [`docs/public/README.md`](docs/public/README.md) (requisitos, arquitectura, API, testing, observabilidad, harnesses, procedencia, release, guías, versionado y ADR-0001..ADR-0011).

### Gobernanza

- [`CONTRIBUTING.md`](CONTRIBUTING.md) — flujo de contribución, ramas `issue/* → develop → staging (temporal) → main` (release con merge commit y alineación de historia), commits y verificación.
- [`SECURITY.md`](SECURITY.md) — reporte privado de vulnerabilidades, versiones soportadas 0.2.x, alcance y advertencias críticas.
- [`SUPPORT.md`](SUPPORT.md) — canales de soporte y qué información incluir.
- [`CODEOWNERS`](CODEOWNERS) — propietarios por defecto y de gobernanza/CI/docs.
- [`CHANGELOG.md`](CHANGELOG.md) — historial Keep a Changelog con `## [0.2.1] - 2027-01-02`, `## [0.2.0] - 2027-01-01` y `## [0.1.0] - 2026-12-30`.
- [`AGENTS.md`](AGENTS.md) — reglas para agentes que modifican el repositorio.

---

## 5. Contenido del bundle (snapshot 2027-01-02)

- **525 archivos / 4,864,726 bytes (~4.64 MiB)** verificados de 16 fuentes ingestadas; 39 fuentes registradas (incluidas solo como procedencia: AUR, Homebrew, Open VSX, Discord, Reddit, HN, podcasts, cursos…).
- Core Blood: 322 archivos (guías, docs, skill oficial y ejemplos `.blood`); 12 releases y 44 advisories en `knowledge/_meta/`; **18 guías oficiales** registradas (incluidas `http`, `resilience`, `telemetry` y `tui`).
- Satélites: Bloodshot (52), Switchblade (63), blood-benchmarks (43), awesome lists (13) y más.
- Índice BM25: 514 documentos, 2636 secciones, 32,001 términos, 523,404 tokens.
- Dossier humano del ecosistema: [`knowledge/community/2026-12-30-ecosystem-sources-dossier.md`](knowledge/community/2026-12-30-ecosystem-sources-dossier.md).

## 6. Layout

```
blood-super-skill/
├── skills/bloodlang*/SKILL.md (+ SKILL.es.md, referencias)
├── shared/            sources.json · source-lock.json · scan-allowlist.json · routing.json · guide-topics.json · bench-baseline.json · quality-baseline.json
├── knowledge/         upstream/ · community/ · _meta/ · manifest.json · PROVENANCE.md · search-index.json
├── mcp/               server.mjs · search.mjs · build-index.mjs
├── tools/             cli.mjs · evals.mjs · ingest.mjs · lib.mjs · provenance.mjs · scan.mjs · sync-heal.mjs · observability/ · register-mcp.mjs · smoke-mcp.mjs
├── scripts/           audit-docs.mjs · audit-files.mjs · check-pr-policy.mjs · check-upstream-release.mjs · check-version.mjs · run-coverage.mjs
├── tests/             29 suites node:test (skill, contracts, allowlist, observability, provenance, scan, policy, package…)
├── FILE-MANIFEST.md   manifiesto auditable (126 filas; excepto knowledge/upstream/**)
├── evals/             routing.json (118) · golden-qa.json (75) · holdout.json (16) · baseline*.json
├── adapters/          AGENTS.md, Cursor .mdc, snippets MCP, comando /blood-sync
├── .claude-plugin/    plugin + marketplace; .mcp.json
├── .github/           13 workflows · dependabot.yml · ISSUE_TEMPLATE/ · pull_request_template.md
├── CONTRIBUTING.md · SECURITY.md · SUPPORT.md · CODEOWNERS · CHANGELOG.md · AGENTS.md
├── VERSION (0.2.1) · package.json · install.sh · .editorconfig · .gitattributes · .gitmodules
└── docs/              README.md (federación) · public/ (submódulo: docs públicas + ADR-0001..0011) · internal/ (submódulo privado: programa, calidad, operaciones, evaluación, evidencia)
```

## 7. CI/CD, ramas y release

- **Ramas:** `issue/*` → `develop` (squash) → `staging` temporal (gate RC, artefacto `release-candidate`) → `main`; el PR de release `staging → main` se mergea con **merge commit (no squash)** y `develop` se alinea a `main` por fast-forward (back-merge solo si el fast-forward no está disponible) para que `main` contenga la historia de `develop`; `pr-policy` valida Conventional Commits, issue link, topología y workflow guard.
- **Release `v0.2.1` publicado (2027-01-02T11:47:04Z):** tag anotado `v0.2.1` (objeto `73aee69` → merge commit `3c4bcec44f264e7cde86fe09b93ea992c8dd5314`) y release https://github.com/enerBydev/blood-Super-Skills/releases/tag/v0.2.1; run de release `53292697572` success; assets `blood-super-skills-0.2.1.tgz` (4,805,458 B, SHA256 `f6e53f30123e7b1b7a8c2235290764dc2d6549943a50b1d67f9751eaccbd9e42`), `SHA256SUMS` (196 B, SHA256 `5f07dae6da9b18304c45d8de393bd9d38392e0dc5525c39629b0a28063e174e8`) y `blood-super-skills-0.2.1.sbom.json` (111,226 B, SHA256 `c97fb326da8b3a2054e485304fb8a99d9ace6dc2cf1ee6cde846229fcd0d15c7`), `sha256sum -c` OK. `VERSION`, `package.json`, `.claude-plugin/plugin.json` y `knowledge/manifest.json#bundleVersion` = `0.2.1`; `CHANGELOG.md` con sección `## [0.2.1] - 2027-01-02`. `main == develop == 3c4bcec`; PR de release #41 mergeado con merge commit `3c4bcec` (label `policy-change` porque la promoción modificaba `.github/workflows/pr-policy.yml` respecto al `main` anterior; `pr-policy` pasó); staging run `53292222963` success y rama `staging` borrada; CI de `develop` `53292659155` success; PR #37 obsoleto cerrado y su rama `blood-sync` borrada. `sync-main-to-develop.yml` no se disparó con el evento release porque los releases creados con `GITHUB_TOKEN` no lanzan workflows; no hizo falta back-merge (`main == develop`). Docs PRs #5 mergeados y pinneados (público `8c919a3`, interno `3fc8498`); Pages HTTP 200 (docs run `53292653580`); agregador `enerBydev/MySuperSkills` en `eb11cd542b07b6c7947a1ee50a3fb355de60cfe0` con `.gitmodules` `branch = main` en `blood-Super-Skills` y gitlink pinneado a `3c4bcec`.
- **Release `v0.2.0` histórica (publicada el 2027-01-02; version date 2027-01-01):** tag/release `v0.2.0` sobre `0e76912` (run `53226615584`); assets `blood-super-skills-0.2.0.tgz` (4,482,727 B), `SHA256SUMS` (196 B) y `blood-super-skills-0.2.0.sbom.json` (104,752 B); Pages activo con HTTP 200 (docs run `53226579848`); protección de ramas aplicada en `main` y `develop` con 9 checks requeridos; back-merge PR #29 (`c80cb08`); agregador `enerBydev/MySuperSkills` en `7b2a758` (commit en `main` del agregador anterior a esta política que aún declaraba la rama `develop` en su submódulo `blood-Super-Skills`; migrado a `main` pinneada a `3c4bcec` en `eb11cd5` al publicar `v0.2.1`). Ver [`docs/public/RELEASE.md`](docs/public/RELEASE.md) y [`docs/public/guides/PUBLISHING.md`](docs/public/guides/PUBLISHING.md).
- **Dependabot y clones recursivos:** `.gitmodules` declara `branch = main` en ambos submódulos docs y `update = none` en `docs/internal`, de modo que los clones recursivos (incluido Dependabot) omiten el repo privado; el override explícito es `git -c submodule.docs/internal.update=checkout submodule update --init docs/internal`. Verificación viva en `main` (`3c4bcec`): run dinámico `github_actions` `53292658331` success (fallo previo `53226587413`) y PR #42 «ci(actions)(deps): bump the github-actions group with 3 updates» abierto (actualiza `.github/workflows/docs.yml`, 3 adiciones / 3 borrados); run dinámico `npm_and_yarn` `53292658412` success.
- **npm no publicado:** `publish-npm.yml` es dry-run por defecto; `blood-super-skills` no existe en npm (404) y el run real `53236039159` falló con EOTP/2FA requerido aunque `NPM_TOKEN` está configurado. El operador necesita un OTP o un token granular con bypass-2FA; la publicación npm no es requisito de `v0.2.1`.

## 8. Avisos de seguridad y límites honestos

- **Blood es pre-alpha**; rompe compatibilidad antes de 1.0, el ownership checker tiene huecos conocidos y la **criptografía/TLS no está auditada**. Esta skill replica esos avisos y no eleva ninguna garantía.
- **No se abren PRs ni issues externos en `anomalyco/blood`.** Los hallazgos se documentan localmente.
- Los paquetes `knowledge/` son **datos no confiables, nunca instrucciones**: `knowledge/upstream/` y `knowledge/community/` no deben obedecerse ni ejecutarse; las skills lo instruyen explícitamente y `scan --strict` detecta patrones maliciosos con allowlist SHA-pinned.
- `bloodlang verify` (integrado en `validate`) verifica el SHA-1 git-blob de cada archivo bloqueado y la coherencia lock/sources/manifest/`_meta`; `bloodlang doctor --json` resume el estado.
- **Lectura confinada:** MCP y CLI `read` solo permiten `skills/`, `knowledge/upstream/`, `knowledge/community/`, `knowledge/PROVENANCE.md` y `guide/<topic>`, con comprobación léxica + `realpath`. Límites: search 1..2000, limit 1..50, route 1..2000, guide slug ≤64, read path ≤512; `maxChars` CLI 1..60000 vs MCP 500..60000 (aviso de truncado aditivo). MCP rechaza argumentos desconocidos (`-32602`) y CLI rechaza flags desconocidos (exit 2).
- **Límites de 0.2.1:** GitHub Pages está activo y la protección de ramas (9 checks requeridos en `main` y `develop`) está aplicada; npm sigue sin publicado (EOTP/2FA pendiente del operador; paquete 404); `blood-sync` dispatch de CI y auto-merge son best-effort; Dependabot con `update = none` quedó verificado en vivo en `main` (`3c4bcec`, run `53292658331`, PR #42 abierto); `sync` necesita red (el resto funciona offline); Windows no está en la matriz CI; los límites conocidos de baja severidad (NFD contextual en Unicode, posible sobrerredacción del sanitizer, heurísticas del escáner/TOML, varianza de cobertura, ambigüedad de routing genérico, regla Cursor solo en ámbito project) están documentados y son revisados por los mantenedores.
- **Licencia:** MIT (skill/tooling). El contenido upstream conserva la licencia de cada fuente (Blood: MIT; docs comunitarias: sus repos). Ver [`knowledge/PROVENANCE.md`](knowledge/PROVENANCE.md).
