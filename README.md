# 🩸 blood-super-skill

**Conocimiento vivo y universal de [Blood](https://blood-lang.org) (`anomalyco/blood`) y todo su SuperStack para agentes de IA.**

Router + 6 skills interconectadas, un bundle de conocimiento **versionado, verificado con SHA y 100% offline**, un CLI cero-dependencias y un servidor **MCP** (BM25) que cualquier agente puede usar: OpenCode, Claude Code, Codex CLI, Cursor, Cline, Windsurf, Gemini, Aider…

> Blood es **pre-alpha** y rompe compatibilidad antes de 1.0. Esta skill fija una versión verificada (hoy **Blood `v0.0.28`**, snapshot del 2026-12-30) y se **auto-actualiza por CI** cuando upstream publica cambios, mediante PR revisable.

---

## 1. Inicio rápido

### Instalación universal (skills + CLI)

```bash
git clone https://github.com/enerBydev/blood-Super-Skills.git
cd blood-Super-Skills
./install.sh                      # skills en OpenCode, Claude, Codex, Cursor y ~/.agents + CLI bloodlang
./install.sh --harness opencode   # solo OpenCode (~/.config/opencode/skills)
./install.sh --project            # instalar dentro del proyecto actual (.opencode/skills, .claude/skills…)
./install.sh --check              # Node, bundle, índice y validación
```

El instalador crea **symlinks** a `skills/bloodlang*` (las actualizaciones del bundle se reflejan al instante), enlaza `bloodlang` en `~/.local/bin` y muestra la configuración MCP exacta con rutas absolutas. Desinstalación: `./install.sh --uninstall`.

### Uso directo del CLI (sin instalar nada)

```bash
node tools/cli.mjs status
node tools/cli.mjs guide ownership
node tools/cli.mjs search "typed effects needs fails" --scope guide
node tools/cli.mjs route "escribe una escena con Bloodshot"
node tools/cli.mjs read knowledge/upstream/blood-core/skills/blood/SKILL.md
```

### Servidor MCP

```bash
node mcp/server.mjs        # JSON-RPC newline sobre stdio, sin dependencias
```

Herramientas expuestas: `bloodlang_search`, `bloodlang_read`, `bloodlang_guide`,
`bloodlang_route`, `bloodlang_status`. Configuración lista para pegar:

- OpenCode: [`adapters/opencode-mcp.json`](adapters/opencode-mcp.json)
- Claude Code: [`adapters/claude-mcp.json`](adapters/claude-mcp.json) (o `claude mcp add bloodlang node /ruta/mcp/server.mjs`)
- Codex: [`adapters/codex-config.toml.snippet`](adapters/codex-config.toml.snippet)
- Plugin Claude: `.claude-plugin/` + `.mcp.json` (compatible con `CLAUDE_PLUGIN_ROOT`)

---

## 2. Las 6 skills

| Skill | Cuándo cargarla |
| --- | --- |
| **`bloodlang`** | Router/entrada universal: protocolo de retrieval, tabla de enrutamiento, reglas pre-alpha, instalación. Incluye `SKILL.es.md`. |
| **`bloodlang-language`** | Escribir/revisar `.blood`: sintaxis, ownership/views, efectos `needs/fails/provide`, concurrencia, bytes, FFI/WASM, UI/TUI, perf, estilo, traps. |
| **`bloodlang-cli`** | CLI `blood`, manifiestos `package.blood`/`workspace.blood`, `caps/grants`, toolchains, `blood pkg`, migraciones, LSP y editores, Homebrew/AUR/Thorn. |
| **`bloodlang-compiler`** | Trabajar **sobre** `anomalyco/blood`: compiler/std/pkg/apps/tools, invariantes, bootstrap, CI, releases, ratchets, política de issues/PRs. |
| **`bloodlang-verify`** | Tests/property/model checking, `pkg/verify`, fuzzing, constant-time, auditoría TLS/crypto, GHSA, límites de seguridad. |
| **`bloodlang-ecosystem`** | Bloodshot, Switchblade, Bleed, Blood Web, Thorn(+registry), bpack, Casket, benchmarks, Blood Watch, gramáticas, listas awesome, registros y proyectos comunitarios. |

El enrutamiento también es ejecutable y determinista: `bloodlang route "<tarea>"` y la herramienta MCP `bloodlang_route` usan [`shared/routing.json`](shared/routing.json) (cubierto por 24 casos de eval).

---

## 3. Pipeline de conocimiento vivo

```
Fuentes oficiales (GitHub API + raw)         Fuentes vivas / comunidad
  anomalyco/blood (docs, skill, pkg, apps…)   blood-lang.org, releases.atom
  bloodshot · switchblade · bleed · web        Discord · X · Reddit · HN
  thorn · thorn-packages · benchmarks …        awesome lists · blood.so · HOL
        │  tools/ingest.mjs (16 fuentes ingestadas, 39 registradas)
        │  • 1 llamada trees API por repo + descargas raw paralelas
        │  • verificación git-blob SHA-1 de cada archivo
        ▼
knowledge/upstream/<source>/…  + _meta/{releases,advisories}.json
knowledge/community/ (dossier del ecosistema + awesome lists)
shared/source-lock.json (tree SHA, conteos, fecha) · knowledge/manifest.json
        │  mcp/build-index.mjs (BM25 por secciones, salida determinista)
        ▼
knowledge/search-index.json  (471 docs · ~2.48k secciones · ~29k términos)
        │
        ├── CLI `bloodlang` (search/guide/read/route/status/validate/eval/sync)
        ├── MCP stdio `bloodlang_*`
        └── Skills `bloodlang*` (Agent Skills estándar, progressive disclosure)
```

- **Runtime 100% offline:** buscar/leer/enrutar no hace red ni necesita tener Blood instalado.
- **Cero dependencias npm:** solo Node ≥20 (se usa `node:crypto`, `node:fs`, `node:readline`…).
- **Procedencia total:** cada archivo viene de una fuente declarada en [`shared/sources.json`](shared/sources.json), con tree SHA y SHA por blob en [`shared/source-lock.json`](shared/source-lock.json); informe legible en [`knowledge/PROVENANCE.md`](knowledge/PROVENANCE.md).
- **Sin LLM en el pipeline:** la sincronización solo copia/verifica/indexa; no resume ni inventa. El contenido curado por humanos son las propias skills y el dossier fechado.

### Auto-actualización con GitHub Actions

- [`.github/workflows/blood-sync.yml`](.github/workflows/blood-sync.yml): cron cada 6h (`23 */6 * * *`), `workflow_dispatch` y `repository_dispatch`; ejecuta `sync → test → validate → eval → index --check` y **abre un PR** con el bundle, lock e índice renovados (nunca push directo a `main`).
- [`.github/workflows/ci.yml`](.github/workflows/ci.yml): tests, validación, evals y frescura del índice en cada push/PR.
- Al publicar el repo, habilita *Settings → Actions → General → Allow GitHub Actions to create and approve pull requests* (o usa un PAT en `GH_TOKEN`).

Actualización manual:

```bash
node tools/cli.mjs sync && npm test && node tools/cli.mjs validate
```

---

## 4. Verificación y calidad

```bash
npm test                 # node:test: bundle, frontmatter, determinismo, BM25, MCP JSON-RPC
node tools/cli.mjs eval  # 24 rutas + 20 golden-QA (44/44 en el snapshot actual)
node tools/cli.mjs validate
node tools/cli.mjs index --check
npm run docs:audit       # federación docs: .gitmodules, manifiestos, enlaces y marcadores
```

El índice es **determinista**: reconstruirlo produce secciones idénticas; el test de determinismo lo comprueba.

La documentación pública vive en el submódulo `docs/public` y la interna en el submódulo privado `docs/internal`; consulta [`docs/README.md`](docs/README.md) para inicialización, clasificación público/internal y actualización pin por commit.

## 5. Contenido del bundle (snapshot 2026-12-30)

- **482 archivos / 4.1 MiB** verificados de 16 fuentes ingestadas; 39 fuentes registradas (incluidas solo como procedencia: AUR, Homebrew, Open VSX, Discord, Reddit, HN, podcasts, cursos…).
- Core Blood: 303 archivos (286 Markdown + ejemplos `.blood` de la skill oficial), 10 releases, 28 advisories.
- Satélites: Bloodshot (50), Switchblade (41), blood-benchmarks (44), awesome lists (13) y más.
- Dossier humano completo del ecosistema (todas las fuentes, GHSA, proyectos, colisiones de nombre): [`knowledge/community/2026-12-30-ecosystem-sources-dossier.md`](knowledge/community/2026-12-30-ecosystem-sources-dossier.md).

## 6. Layout

```
blood-super-skill/
├── skills/bloodlang*/SKILL.md (+ references/, SKILL.es.md)
├── shared/            sources.json · source-lock.json · routing.json · guide-topics.json
├── knowledge/         upstream/ · community/ · _meta/ · manifest.json · PROVENANCE.md · search-index.json
├── mcp/               server.mjs · search.mjs · build-index.mjs
├── tools/             cli.mjs · ingest.mjs · lib.mjs
├── tests/ evals/      node:test + routing/golden JSON
├── adapters/          AGENTS.md, Cursor .mdc, snippets MCP, comando /blood-sync
├── .claude-plugin/    plugin + marketplace; .mcp.json
├── .github/workflows/ ci.yml · blood-sync.yml
├── install.sh
└── docs/              README.md (federación) · public/ (submódulo: architecture, guides, reference, adr) · internal/ (submódulo privado: program, quality, operations, evidence, evaluation)
```

## 7. Avisos de seguridad

Blood es pre-alpha; el checker de ownership tiene huecos conocidos y la criptografía/TLS no está auditada. Esta skill replica esos avisos y no eleva ninguna garantía. Los paquetes `knowledge/` son datos estáticos; el servidor MCP solo lee archivos dentro del bundle y rechaza *path traversal*.

## Licencia

MIT (skill/tooling). El contenido upstream conserva la licencia de cada fuente (Blood: MIT; docs comunitarias: sus repos). Ver [`knowledge/PROVENANCE.md`](knowledge/PROVENANCE.md).