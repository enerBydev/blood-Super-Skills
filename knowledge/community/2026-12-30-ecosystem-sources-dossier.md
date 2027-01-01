# Blood (anomalyco/blood) y su ecosistema: mapa total de fuentes de conocimiento

**Entregable de investigación ·** Fecha de verificación: **2026-12-30** (todo lo aquí listado se comprobó ese día con la API de GitHub, los sitios en vivo y descargas directas).
**Autor de la investigación:** Crux-Alpha para enerby.
**Carpeta de evidencia descargada:** [`blood-ecosystem-evidence/`](./blood-ecosystem-evidence/) (16 MB: snapshot de los 286 Markdown oficiales con rutas reales en `official-markdown-tree/`, JSON de la API, censo de Blood Watch, advisories, releases, búsquedas y READMEs de los satélites).

> Blood es un lenguaje de programación general, compilado a nativo y WebAssembly, *memory-safe* sin recolector de basura, con *typed effects*, *refinement types*, verificación integrada y compilador auto-hospedado. Repo: <https://github.com/anomalyco/blood> · Sitio: <https://blood-lang.org> · Licencia MIT · Estado: **pre-alpha** (sin compatibilidad hacia atrás antes de 1.0; criptografía/TLS no auditadas).

---

## 0. Resumen ejecutivo: las 12 fuentes que primero hay que leer

1. **README oficial (EN):** <https://github.com/anomalyco/blood/blob/dev/README.md> — instalación, características, baterías incluidas, cripto/TLS, mapa del repo. También en [简体中文](https://github.com/anomalyco/blood/blob/dev/README.zh.md) y [繁體中文](https://github.com/anomalyco/blood/blob/dev/README.zht.md).
2. **Skill oficial para agentes:** [`skills/blood/SKILL.md`](https://github.com/anomalyco/blood/blob/dev/skills/blood/SKILL.md) + 4 referencias (`language.md`, `errors.md`, `packages.md`, `traps.md`) + 16 ejemplos `.blood`. Es la fuente más densa y operativa (sinopsis de sintaxis, CLI, std, ownership, pitfalls).
3. **Guías oficiales (`blood guide`):** [`docs/guide/README.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/README.md) con 14 tarjetas: language, ownership, effects, bytes, packages, concurrency, testing, ui, perf, ffi, style, naming, traps, upgrading. Registro canónico en `docs/guide/topics.tsv`.
4. **`llms.txt` oficial:** <https://blood-lang.org/llms.txt> — índice corto para modelos/agentes con ejemplos verificados.
5. **Documentación de arquitectura para contribuir:** [`docs/README.md`](https://github.com/anomalyco/blood/blob/dev/docs/README.md) → `compiler-workflow.md`, `style.md`, `invariants.md`, `blood-defaults.md`, `targets.md`, `releasing.md`, `windows-bootstrap.md`, `features/ownership-spec.md` (las 16 reglas de ownership).
6. **READMEs de las "baterías":** [`pkg/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/README.md) (95 paquetes, 93 README), [`std/README.md`](https://github.com/anomalyco/blood/blob/dev/std/README.md), [`apps/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/README.md) (25 apps `b*`), [`examples/README.md`](https://github.com/anomalyco/blood/blob/dev/examples/README.md), [`bench/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/README.md), [`tools/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/README.md), [`editors/README.md`](https://github.com/anomalyco/blood/blob/dev/editors/README.md).
7. **Changelog y releases:** <https://blood-lang.org/changelog.html> · <https://github.com/anomalyco/blood/releases> (v0.0.19–v0.0.28) · notas en `releases/v*.md` · migraciones `releases/migrations/to-*.blood` · en cada release: `UPGRADE.md`, `api-diff.txt`, `api-sigs.tar.gz`, `SHA256SUMS.txt`.
8. **Seguridad:** [`.github/SECURITY.md`](https://github.com/anomalyco/blood/blob/dev/.github/SECURITY.md) + **28 advisories públicos GHSA** + guía de auditoría TLS [`pkg/tls/tls-audit-onboarding.md`](https://github.com/anomalyco/blood/blob/dev/pkg/tls/tls-audit-onboarding.md).
9. **Discord oficial:** <https://discord.gg/blood-lang> (4.091 miembros / 1.265 en línea al verificar).
10. **Censo del ecosistema (Blood Watch):** <https://blood-watch.kit-langton.workers.dev/> con datos abiertos `/data/latest.json`, `/data/history.json`, `/data/repos.csv` (5.600 repos Blood públicas detectadas).
11. **Mejores listas curadas:** [hashgraph-online/awesome-blood](https://github.com/hashgraph-online/awesome-blood) (386★, con registro/escáner HOL), [awesome-blood/awesome-blood](https://github.com/awesome-blood/awesome-blood) + <https://awesome-blood.com> (guías, cheatsheet, comparativas y explorador de repos), [blood.so](https://blood.so/) (directorio de proyectos/paquetes con RSS y datos).
12. **Repos oficiales satélite de Anomaly:** [bloodshot](https://github.com/anomalyco/bloodshot) (estudio de cine, 7,7k★), [switchblade](https://github.com/anomalyco/switchblade) (launcher, 861★), [bleed](https://github.com/anomalyco/bleed) (diseño, 417★), [blood-web](https://github.com/anomalyco/blood-web) (framework web, 372★), [thorn](https://github.com/anomalyco/thorn) + [thorn-packages](https://github.com/anomalyco/thorn-packages) (package manager/registro), [blood-benchmarks](https://github.com/anomalyco/blood-benchmarks), [blood-watch](https://github.com/anomalyco/blood-watch), [bpack](https://github.com/anomalyco/bpack), [casket](https://github.com/anomalyco/casket), [blood-textmate](https://github.com/anomalyco/blood-textmate), [tree-sitter-blood](https://github.com/anomalyco/tree-sitter-blood), [blood-discord-bot](https://github.com/anomalyco/blood-discord-bot).

---

## 1. El repositorio central `anomalyco/blood` (fuente canónica)

### 1.1 Metadatos verificados (API de GitHub, 2026-12-30)

| Campo | Valor |
|---|---|
| Descripción | "A stupidly fast language for building anything." |
| Creado / última push | 2026-12-12 / 2026-12-30 (activo a diario) |
| Rama por defecto | `dev` (existen además ~100+ ramas `feat/*`, `ci/*`, `bn/*`…) |
| Licencia | MIT (+ `THIRD-PARTY-NOTICES.md`, `UNICODE-LICENSE.txt`) |
| Web oficial | <https://blood-lang.org> |
| Topics | `blood`, `cli`, `compiler`, `programming-language`, `refinement-types` |
| Estrellas / forks | ≈28,7k / 1.405 (cifra viva: 28.665→28.688 durante la investigación) |
| Issues / PRs históricos (búsqueda) | 5.947 issues + 7.343 PRs (abiertos y cerrados); el contador del repo marca ~4.241 issues abiertos (incluye PRs) |
| Contribuidores | 16 (incluyendo anónimos; se no aceptan PRs externos, ver §1.8) |
| Releases | 10: `v0.0.19` (2026-12-22) … `v0.0.28` (2026-12-30), todos no-prerelease |
| Security advisories | 28 GHSA públicos |
| Wiki / Discussions / Projects / GitHub Pages | **desactivados** en el repo principal (el conocimiento vive en el árbol Git, releases, sitio y Discord) |
| Tamaño del árbol `dev` | 8.168 archivos; 6.915 `.blood`; 286 Markdown; 2.467 `.blood` en `compiler/`; 685 en `std/`; 95 directorios en `pkg/` (93 README); 25 apps en `apps/`; 24 ejemplos `.blood`; 21 archivos de skill |

### 1.2 Distribución del conocimiento *dentro* del repo

| Ruta | Qué contiene y cómo usarla |
|---|---|
| `README.md`, `README.zh.md`, `README.zht.md` | Presentación, instalación (`curl … install.sh`), ejemplos de tests/race/SQL/HTTP/UI, tabla de paquetes, cripto/TLS, índice de directorios. |
| `AGENTS.md` | Briefing para agentes que trabajan en el compilador: ruta de lectura, workflow (`blood load/test/check/lint/build`), invariantes arquitectónicas, reglas de nombres/env/CI. |
| `CLAUDE.md` | Redirige a las instrucciones del repo (11 bytes; el contenido real está en `AGENTS.md`). |
| `CONTRIBUTING.md` | **No se aceptan PRs externos**; cómo reportar issues (plantillas, límites anti-bulk 5/hora y 10/día), triaje automático, seguridad. |
| `CODE_OF_CONDUCT.md` | Código de conducta. |
| `.github/SECURITY.md` | Reporte privado por GitHub Security Advisories; alcance; límites honestos del checker de ownership, FFI, caché, contratos, HashMap, Windows, `calls.jsonl`; lista de componentes cripto no auditados. |
| `.github/ISSUE_TEMPLATE/` | `bug_report.md`, `compiler_bug.md`, `feature_request.md`, `config.yml`; más `PULL_REQUEST_TEMPLATE.md`, `CODEOWNERS`. |
| `.github/workflows/` | 18 pipelines: `ci.yml`, `nightly.yml`, `compiler-release.yml`, `release-tool.yml`, `windows.yml`, `deploy-site.yml`, `bench-receipts.yml`, `crypto-{binsec,ctgrind,limbo,wycheproof}.yml`, `bsqlite-trust.yml`, `mcp-conformance` implícito, `ui-{dxil,ios}.yml`, `ratchet-diff.yml`, `sync-tree-sitter.yml`, etc. Son también documentación ejecutable de cómo se verifica el proyecto. |
| `.github/release/` | Scripts y metadatos de release (`tools.json`, `seed.json`, `push-homebrew.sh`, `push-aur.sh`, `stage-aur.sh`, `compiler-publish.sh`…): documentan los canales oficiales de distribución. |
| `docs/` | Documentación de ingeniería (ver §1.4). |
| `docs/guide/` | Las 14 tarjetas oficiales que también sirve `blood guide` (ver §1.3). |
| `skills/blood/` | Skill de agente oficial (ver §1.5). |
| `examples/` | 4 ejemplos independientes con README: `c-library`, `c-host`, `easyracer` (15 escenarios de concurrencia), `llm-gateway` (proxy streaming con self-test de 1024 streams). Los starters pequeños viven en `skills/blood/examples/`. |
| `apps/` | 25 aplicaciones CLI `b*` (clones/adopciones): `bgrep`, `bfd`, `bjq`, `bsed`, `bawk2`, `bbat`, `bbench`, `bcsv`, `bdev`, `bdiff`, `bdu`, `bfzf`, `bhash`, `blood-loc`, `blood-sd`, `blood-tools`, `bmd`, `bpm`, `bproto`, `bsort`, `bsqlite`, `bterm`, `btoml`, `bwc`; cada una con README y casi todas CHANGELOG. Índice: `apps/README.md`. |
| `std/` | Biblioteca estándar (`vec`, `map`, `sort`, `json`, `bytes`, `text`, `time`, `url`, `compress`, `crypto`, `sys`, `tasks`, `sync`, `test`, `sim`, `ws`…) con README de área y tests `*_tests.blood`. |
| `pkg/` | 95 paquetes first-party (UI/TUI, SQL, HTTP/gRPC/QUIC, cripto/TLS, formatos, compresión, ML, gráfico/audio, MCP, verify…), 93 con README propio. Índice completo en `pkg/README.md`. |
| `compiler/` | Compilador auto-hospedado en Blood (2.467 `.blood`); `compiler/README.md`, `compiler/syntax/README.md`, `compiler/prove/README.md`, `compiler/llvm/AGENTS.md`. |
| `tools/` | 16+ harness de verificación/release: `bconform`, `binsec`, `blood-swift`, `bsqlite-trust`, `ctgrind`, `diff-fuzz`, `install` (instaladores POSIX/Windows), `mcp-conformance`, `mutants`, `own-shadow`, `prof`, `tls-bogo`, `tls-limbo`, `ui-preview`, `verify/windows-abi`, `wycheproof`; índice `tools/README.md`. |
| `bench/` | Benchmarks dentro del repo (`wasm`, `jsonbench`, `zoekt`, `io_uring`, `scheduler-eval`, `everyday/{todobackend,etl,webhook-hub}`, `ui`, `tui-stack`, `concurrency-arena`, `compress`, `bsqlite`, `blood-test`…) con README por área. |
| `site/` | Código fuente de blood-lang.org en Blood (201 archivos): `builder/` (SSG que genera `/` y `/changelog.html` desde `releases/`), `worker/` (redirects, `/api/stars`, `/install.sh`, CSP), `app/`, `requiem/`, `seq/`, `anime_seq/`, `llms.txt`, `README.md`. |
| `releases/` | Notas `v0.0.19.md`…`v0.0.28.md` y migraciones `migrations/to-0.0.24.blood`…`to-0.0.29.blood` (reglas `.Rename`/`.Note` que ejecuta `blood rewrite`). |
| `editors/` | Soporte oficial de editores (ver §4). |

### 1.3 Las guías oficiales (`docs/guide/`, también offline con `blood guide`)

Registro canónico `docs/guide/topics.tsv` (id, límite de bytes, título, resumen). Las 14 tarjetas:

1. `language.md` — sintaxis, tipos, structs/enums, pattern matching, traits, genéricos, loops, closures, visibilidad.
2. `ownership.md` — borrows, `mut`/`move`, tipos lineales, buffers de 24 B, vistas, escalera de clone.
3. `effects.md` — `needs/fails/provide`, `try/catch`, `?/??`, `defer/errdefer`, códigos de diagnóstico.
4. `bytes.md` — `Bytes`, `[u8]`, `str` vs `Vec<u8>`, UTF-8, `Reader`, `bind.Pack`.
5. `packages.md` — `package.blood`, `workspace.blood`, `blood pkg`, toolchains, fuentes `.Blood/.Path/.Git`, `caps`/`grants`.
6. `concurrency.md` — Tasks, PoolTasks, concurrencia estructurada, canales, Mutex, atómicos, cancelación.
7. `testing.md` — tests, asserts, `dbg()`, TempDir, MemFs, flags de `blood test`, seeds, `pkg/verify`.
8. `ui.md` — `pkg/ui` nativo, `pkg/tui`, `pkg/terminal`.
9. `perf.md` — `blood profile/bench`, `@budget`, `@overflow`, SIMD, clones ocultos.
10. `ffi.md` — C, `extern service`, `@export`, `abi.C`, builds de librería, WebAssembly.
11. `style.md` — estilo e idiomas Prefer/Avoid, layout, visibilidad, DSLs de build.
12. `naming.md` — vocabulario canónico y sufijos.
13. `traps.md` — trampas comunes, refusals de CLI y huecos actuales.
14. `upgrading.md` — `blood update`, toolchains, `UPGRADE.md`, `api-diff.txt`, `pkg update`, `rewrite`, `lint --fix`.

Además: `examples_tests.blood` (código de las guías verificado por CI). La CLI añade los temas dinámicos `overview`, `std` (`blood guide std` con firmas de la std) y `list`.

**La CLI como fuente viva de verdad:** `blood guide [tema]`, `blood guide std`, `blood map 'std.*' [--sig|--docs|--deps|--outline]`, `blood show --docs SÍMBOLO`, `blood pkg search [consulta]` (catálogo offline), `blood lsp` (servidor de lenguaje). Los `///` doc comments del código se consultan con `map/show`; AGENTS.md ordena no copiar inventarios que puedan quedar obsoletos.

### 1.4 Documentación de ingeniería y gobierno (`docs/` y archivos raíz)

- `docs/README.md` — tabla índice.
- `docs/compiler-workflow.md` — editar/probar/lint/build tocando `compiler/`, `std/`, `pkg/`; caché en `~/.cache/blood`.
- `docs/style.md` — estilo de la casa, naming, carpetas, visibilidad, APIs, build DSLs, lint.
- `docs/invariants.md` — invariantes de arquitectura, dueños canónicos y checklist de revisión.
- `docs/blood-defaults.md` — defaults de runtime/std, qué sacrifican y cómo sobrescribirlos.
- `docs/targets.md` — valores de `--target`, outputs y estado (nativo + WASM; targets cruzados).
- `docs/releasing.md` — proceso de releases del compilador y de las 25 herramientas, servicio `anoma.ly/release`, Homebrew/AUR, artefactos.
- `docs/windows-bootstrap.md` — build en Windows (experimental).
- `docs/features/ownership-spec.md` — **las 16 reglas de ownership** con programas aceptados/rechazados; ejemplos ejecutables en `docs/features/examples/ownership-spec/` y `trait-calls/`.
- Guías de paquetes grandes: `pkg/ui/README.md` (+ `AGENTS.md`, `android/`, `desktop/`, `web/`, `doc/`, `handoff/`, `render_plan/`, `tokens/`, `authority/`), `pkg/tui/README.md` + `INTERFACE.md`, `pkg/terminal/AGENTS.md`, `pkg/sql/AGENTS.md`, `pkg/ui/linux/AGENTS.md`, `compiler/llvm/AGENTS.md`.
- `pkg/tls/tls-audit-onboarding.md` — onboarding para auditores de `pkg/tls` y `std.crypto`.

### 1.5 Skill oficial para agentes (conocimiento empaquetado para IA)

Directorio [`skills/blood/`](https://github.com/anomalyco/blood/tree/dev/skills/blood) (21 archivos):

- `SKILL.md` (17,8 KB): frontmatter `name: blood`; tabla "Write this / Not"; firmas cotidianas de `std` generadas; sección "Already Exists"; crypto/TLS; modelo de proyecto; ownership; naming; pitfalls; **tabla completa de la CLI** (`new/guide/show/load/check/lint/rewrite/map/test/build/run/bench/profile/pkg/cache/toolchain/update/lsp` y flags globales); instalación con script y procedimiento manual; tabla "Where to read next".
- `references/language.md` (42 KB), `references/errors.md` (14,5 KB), `references/packages.md` (12,2 KB), `references/traps.md` (26 KB).
- `examples/`: `hello.blood`, `tour.blood`, `cli/main.blood`, `io.blood`, `top3.blood`, `bytes.blood`, `byte_keys.blood`, `concurrency.blood`, `defer.blood`, `filter.blood`, `ints.blood`, `kqueue_server.blood`, `memfs.blood`, `smoke.blood`, `par_bytes_tests.blood`.

El README indica a los agentes: *"Set up Blood from https://github.com/anomalyco/blood and read its skill."* El sitio `llms.txt` complementa esto para consumo web.

### 1.6 Sitio web oficial y sus artefactos

- **<https://blood-lang.org/>** — landing con tour interactivo, benchmarks (`#bench`), borrowing (`#borrowing`), efectos (`#effects`), verificación (`#verify`), UI (`#ui`); enlace a Discord, GitHub, blood-benchmarks, `pkg/ui`, Anomaly.
- **<https://blood-lang.org/changelog.html>** — changelog renderizado desde `releases/v*.md` (la meta descripción durante la verificación citaba v0.0.27 aunque la API ya tenía v0.0.28: el sitio se redespliega tras el release).
- **<https://blood-lang.org/llms.txt>** — índice para LLMs (idéntico a `site/llms.txt`).
- **Instaladores:** <https://blood-lang.org/install.sh> (POSIX, verifica SHA-256 fail-closed, instala en `~/.blood`, toolchains versionadas) e <https://blood-lang.org/install.ps1> (Windows por-usuario, cero UAC). Copias canónicas en `tools/install/`.
- **`card.png`** (Open Graph), `favicon.svg`, `robots.txt`, `sitemap.xml` (solo `/` y `/changelog.html`).
- El `llms.txt` enlaza ejemplos `.blood.txt` (`orbit`, `derive-soa/json/cli/http`, `examples`, `concurrency`, `incremental`, `refinements`, `shrinking`, `airlock`): en el momento de la verificación esas rutas `.txt` daban 404 en el host (el build las genera desde `site/`; el despliegue iba detrás de `dev`). El código fuente de esos ejemplos sí existe en el árbol (`site/app/ex_*.blood`, `skills/blood/examples/`).

### 1.7 Releases, changelog, migraciones y feeds

- GitHub Releases: <https://github.com/anomalyco/blood/releases> — 10 releases estables `v0.0.19`…`v0.0.28` (22–30 dic 2026). Activos por release (últimas): `blood-<ver>-linux-x86_64.tar.gz`, `blood-<ver>-linux-arm64.tar.gz`, `blood-<ver>-macos-arm64.tar.gz`, `blood-<ver>-windows-x86_64.zip`, `SHA256SUMS.txt`, `UPGRADE.md`, `api-diff.txt`, `api-sigs.tar.gz`.
- Notas dentro del repo: `releases/v0.0.19.md` … `v0.0.28.md` (con enlaces a los GitHub Actions runs de cada compilación).
- Migraciones mecánicas: `releases/migrations/to-0.0.24.blood`, `to-0.0.26`, `to-0.0.27`, `to-0.0.28`, `to-0.0.29` (135 reglas en la 0.0.24: 57 `.Rename`, 78 `.Note`). Se aplican con `blood rewrite --to X.Y.Z [--apply]`.
- Feeds Atom: <https://github.com/anomalyco/blood/releases.atom> (10 entradas) y <https://github.com/anomalyco/blood/commits/dev.atom> (20 commits).
- **Servicio de release de Anomaly (feed JSON oficial de actualizaciones):** `https://anoma.ly/release/<tool>/cli/<stable|dev>.json` y descargas en `https://anoma.ly/release/<tool>/cli/stable/<target>`. Verificado en vivo: `blood` 0.0.28, `bgrep` 0.1.9, `bloodshot` 0.1.1. Para apps de escritorio: `https://anoma.ly/release/<app>/desktop/stable.json` (p. ej. bleed, switchblade).

### 1.8 Issues, PRs, seguridad y gobierno como fuente de conocimiento

- **Issues:** <https://github.com/anomalyco/blood/issues> — 5.947 issues históricos; labels: `area/compiler|install|pkg|release|std|tools|ui`, `bug`, `crash`, `data-loss`, `documentation`, `duplicate`, `enhancement`, `fixed-on-dev`, `good first issue`, `hang`, `has-pr`, `help wanted`, `incremental-cache`, `invalid`, `miscompile`, `needs-decision`, `needs-repro`, `needs-retest`, `P0`, `P1`, `perf`, `question`, `regression`, `tracking`, `wontfix`. Los issues `pain`/`debt` se citan en AGENTS.md como trabajo abierto.
- **PRs:** 7.343 históricos (mayoría internos; los PRs externos están deshabilitados por política; `pull_request_creation_policy: collaborators_only`). Los commits y ramas `feat/*` documentan diseño en curso (p. ej. `feat/formal-verify`, `feat/crypto-mlkem768-mldsa65`, `feat/linux-wayland-desktop`).
- **Seguridad:** 28 GHSA públicos (lista completa en el Apéndice C y en `data/blood-advisories.json`), p. ej. UAF por vistas, bypass de hostname en QUIC, maleabilidad ECDSA en deny-set de TLS, ejecución de código del compilador con `blood check`, escritura vía symlink, etc. Política: solo `latest` y `dev` reciben fixes.
- **Verificación criptográfica:** `tools/wycheproof/` (vectores C2SP Wycheproof), `tools/tls-limbo/` (x509-limbo), `tools/tls-bogo/` (BoGo de BoringSSL), `tools/ctgrind/` (constant-time dinámico con Valgrind), `tools/binsec/` (BINSEC a nivel binario), `tools/bsqlite-trust/` (fuzzing), `tools/diff-fuzz/`, `tools/mutants/`, `tools/mcp-conformance/`, `tools/bconform/`.
---

## 2. El ecosistema oficial de `anomalyco` (repos satélite)

La organización **Anomaly (@anomalyco, <https://anoma.ly>, X [@anomalyco](https://x.com/anomalyco), correo hello@anoma.ly)** tiene 121 repos públicos; la mayoría son de sus otros productos (OpenCode, SST, Rune, OpenTUI, Hex, Rift, etc.). Los repos directamente Blood son **14** por descripción/topics/homepage, más la infraestructura de distribución y dependencias verificadas desde la documentación del core. El censo Blood Watch marca **17** repos del grupo `anomaly` con código Blood (incluye `hex`, `baku`, `psychoscript`, `isocast`, `crypt`, `wrath`, `thermite`, que contienen algo de Blood aunque su producto principal sea otro).

### 2.1 Tabla de los 14 repos centrales del ecosistema Blood

| Repo | ★ | Qué es y fuentes de conocimiento propias |
|---|---:|---|
| [anomalyco/blood](https://github.com/anomalyco/blood) | ~28,7k | El lenguaje/compilador (§1). |
| [anomalyco/bloodshot](https://github.com/anomalyco/bloodshot) | 7.699 | "Code-first film studio" en Blood (rama `dev`, target Blood 0.0.23, app 0.1.x). **Documentación abundante:** [`docs/README.md`](https://github.com/anomalyco/bloodshot/blob/dev/docs/README.md) + `setup.md`, `films.md`, `editing.md`, `cloth.md`, `style.md`, `GLOSSARY.md`; [`ARCHITECTURE.md`](https://github.com/anomalyco/bloodshot/blob/dev/ARCHITECTURE.md), `CONTRIBUTING.md`, `.github/SECURITY.md`; changelogs `changelog/0.1.0.md`, `0.1.1.md`; **skill propia** [`skills/bloodshot/SKILL.md`](https://github.com/anomalyco/bloodshot/blob/dev/skills/bloodshot/SKILL.md) con 17 referencias (`first-film`, `acting`, `camera`, `direction`, `engine`, `footage`, `geometry`, `grade`, `graphics`, `iteration`, `lighting`, `liquid`, `materials`, `qa`, `rendering`, `sim-limits`, `simulation`, `sound`, `type-effects`) y ejemplos `celadon.blood`, `copper_relay.blood`, `fur_detail.blood`; notas de investigación `perf/cloth-*.md` (7); `scripts/farm/README.md`, `scripts/performance/README.md` (+`godot/`); `assets/instruments/README.md`, `assets/lroc-lola.md`. Instalación por script, Homebrew y AUR (`bloodshot-bin`). |
| [anomalyco/switchblade](https://github.com/anomalyco/switchblade) | 861 | Launcher nativo (macOS/Win/Linux) escrito en Blood con Metal/D3D12/Vulkan; sitio <https://anoma.ly/switchblade/>. **Docs:** [`docs/`](https://github.com/anomalyco/switchblade/tree/dev/docs) → `ARCHITECTURE.md`, `DEEP-LINKS.md`, `EXTENSIONS.md`, `MIGRATING-FROM-RAYCAST.md`, `PLUGINS.md`, `SIMULATION.md`, `SYNC.md`, `THEMES.md`, `hot-reload.md`; **fuentes para agentes:** [`site/llms.txt`](https://anoma.ly/switchblade/llms.txt), [`site/llms-full.txt`](https://anoma.ly/switchblade/llms-full.txt), [`site/skill.md`](https://anoma.ly/switchblade/skill.md) (CLI `switchblade` + servidor MCP `switchblade mcp`); 23 changelogs `changelog/0.1.0…0.1.23`; `AGENTS.md`, `site/README.md`, `libs/ui/AGENTS.md`, `libs/bwasm/VENDORED.md`. Descargas y feeds `anoma.ly/release/switchblade/...`; Homebrew Cask y AUR `switchblade-bin`. |
| [anomalyco/bleed](https://github.com/anomalyco/bleed) | 417 | Herramienta de diseño en navegador (~88% Blood, ~285k líneas; WASM + binarios nativos de escritorio). Sitio <https://bleed.build>; **[`/llms.txt`](https://bleed.build/llms.txt)** y `/llms-full.txt`; **skill** [`skills/bleed-design/SKILL.md`](https://github.com/anomalyco/bleed/blob/main/skills/bleed-design/SKILL.md); `CONTRIBUTING.md`; paquete interno `pkg/doc/`; **API para agentes:** MCP universal en `https://bleed.build/mcp` (83 herramientas de documento + 7 de proyecto), MCP local `bleed mcp`, RPC por sesión (325 comandos); descargas desktop y feed `anoma.ly/release/bleed/desktop/stable.json`; releases en GitHub. |
| [anomalyco/blood-web](https://github.com/anomalyco/blood-web) | 372 | Framework web unificado para Blood (SSG/SSR/streaming/islands/live/SPA), Blood `v4`/0.0.28. Docs: `README.md` (estado, tamaños JS/WASM, layout, uso desde otro repo, build/test), [`docs/research.md`](https://github.com/anomalyco/blood-web/blob/dev/docs/research.md), [`docs/migrating-a-landing-page.md`](https://github.com/anomalyco/blood-web/blob/dev/docs/migrating-a-landing-page.md), `AGENTS.md`, `CONTRIBUTING.md`; ejemplo completo del sitio de Blood en `examples/blood-lang/` (copia versionada de `site/`). El sitio oficial blood-lang.org se construye sobre blood-web + Thermite. |
| [anomalyco/thorn](https://github.com/anomalyco/thorn) | 160 | Package manager/build system con recetas JavaScript, escrito en Blood. Docs: `README.md` (instalación de herramientas, perfiles, OCI, cross-compile, caché binaria, build del primer paquete), [`LIBRARY.md`](https://github.com/anomalyco/thorn/blob/dev/LIBRARY.md) (API embebible), `MACOS.md`, `WINDOWS.md`, `UPGRADE.md`, `DOGFOOD.md`, `RELEASING.md`, `THIRD_PARTY.md`, `AGENTS.md`; `cache/README.md`, `cache/builder/README.md`; 15+ ejemplos (`hello-c`, `cross`, `embed/app`, `scoped/*`, `bpack`). Instalación `brew install anomalyco/tap/thorn`. |
| [anomalyco/thorn-packages](https://github.com/anomalyco/thorn-packages) | 7 | Registro por defecto de thorn: **164 directorios de paquetes** (cada uno con `package.js`/receta): `blood`, `blood-bin`, `bloodshot`, `bpack`, `ffi`, `opencode`, `node`, `python`, `rust`, `go`, `docker`, `postgres`, `redis`, `caddy`, `ffmpeg`, `bun`, `zig`(no), etc. Reglas en `AGENTS.md`; `README.md` describe plataformas, resolución, descubrimiento de releases, delegación, bootstraps. Comandos `thorn search/info/versions`. |
| [anomalyco/blood-benchmarks](https://github.com/anomalyco/blood-benchmarks) | 44 | Benchmarks reproducibles Blood vs Rust/C/C++/Go/Zig (y Rattle). **[`METHODOLOGY.md`](https://github.com/anomalyco/blood-benchmarks/blob/main/METHODOLOGY.md)**, `AGENTS.md`, `THIRD-PARTY-NOTICES.md`; 42 suites con `BUILD.md` propio en `benches/*/` (grep, json, csv, regex, http, c10k, wasm, zoekt, scheduler, compile-scale 1.04M LOC, 1brc, brotli, bsqlite, ray-tracer, wireguard…), `benches/lossless/RESULTS.md`, `benches/scheduler/WORKLOADS.md`; receipts en `results/`, generador de `site/index.html` y charts; pin de compilador `.blood-version` (0.0.26). |
| [anomalyco/blood-watch](https://github.com/anomalyco/blood-watch) | 41 | Rastrea repos Blood públicos, deduplica `.blood` idénticos, publica censo horario, gráficos, CSV/JSON y OG. Escrito 100% en Blood (0.0.22) con std + `image/csv/regex/http`. Sitio vivo <https://blood-watch.kit-langton.workers.dev>; datos: [`/data/latest.json`](https://blood-watch.kit-langton.workers.dev/data/latest.json) (3,5 MB), `/data/history.json`, [`/data/repos.csv`](https://blood-watch.kit-langton.workers.dev/data/repos.csv) (5.600 filas); `README.md` con layout, build, deploy, denylist, subpath hosting. |
| [anomalyco/bpack](https://github.com/anomalyco/bpack) | 34 | Construye imágenes OCI desde Dockerfiles en Blood sin Docker/BuildKit/demonio (namespaces Linux). `README.md` extenso (instalación con Thorn, uso como librería, build/publish/multi-plataforma, cachés, límites, rendimiento vs Podman/Buildah); ejemplo embebido `examples/embedded/`. |
| [anomalyco/casket](https://github.com/anomalyco/casket) | 17 | Aislamiento nativo de builds (Linux/macOS/Win) en Blood; librería + ejecutable. `README.md` (contrato de host, Apple CLT, smoke), `WINDOWS.md`, `RELEASING.md`, `changelog/0.1.0.md`, `0.2.0.md`. |
| [anomalyco/blood-textmate](https://github.com/anomalyco/blood-textmate) | 6 | Espejo standalone de la gramática TextMate (`source.blood`) para GitHub Linguist y resaltadores compatibles (VS Code/Cursor/Windsurf/VSCodium, Shiki). `README.md` con instalación `.vsix`, symlink de desarrollo, uso en Shiki y depuración. |
| [anomalyco/tree-sitter-blood](https://github.com/anomalyco/tree-sitter-blood) | 13 | Espejo de los artefactos generados del parser Tree-sitter (ABI 15: `parser.c`, `grammar.json`, `node-types.json`, headers) para que Zed/Neovim compilen directo con C. 16 archivos, sin README; la gramática autora está en `editors/tree-sitter/` del repo core. |
| [anomalyco/blood-discord-bot](https://github.com/anomalyco/blood-discord-bot) | 3 | Servidor MCP de la REST API v10 de Discord, cero dependencias, escrito en Blood (0.0.22); modos stdio y `--http`; `README.md` (herramientas, variables, build) + `AGENTS.md`. |

### 2.2 Infraestructura oficial de la que depende Blood (referenciada desde sus docs)

- [anomalyco/homebrew-tap](https://github.com/anomalyco/homebrew-tap) — tap oficial de Homebrew. Fórmulas verificadas en el árbol: **`blood.rb` (v0.0.28, fórmula con URL al release oficial y SHA256), `bloodshot.rb`, `thorn.rb`, `casket.rb`, `blood-tools.rb`, `bawk.rb`, `bcsv.rb`, `bdiff.rb`, `bdu.rb`, `bfd.rb`, `bgrep.rb`, `bjq.rb`, `bpm.rb`, `bsort.rb`, `btoml.rb`**; Casks: **`switchblade.rb`** (más `hex`, `furiten`, `spaceman` de otros productos). Uso: `brew install anomalyco/tap/blood` · `brew install --cask anomalyco/tap/switchblade`.
- [anomalyco/awslc](https://github.com/anomalyco/awslc) — bibliotecas estáticas precompiladas y prefijadas de AWS-LC + Argon2; referenciada 4 veces desde `pkg/crypto/awslc/README.md` y `pkg/tls/awslc/README.md` (backend criptográfico recomendado para apps reales).
- [anomalyco/thermite](https://github.com/anomalyco/thermite) — herramienta IaC/despliegue (85★) usada por `site/thermite.js` para publicar blood-lang.org en Cloudflare Workers + Static Assets.
- [anomalyco/scoop-bucket](https://github.com/anomalyco/scoop-bucket) — **archivado**; solo contiene `sst.json` y `torpedo.json`: no hay paquete Blood para Scoop.
- Referencias de procedencia de código (no dependencias de runtime): [anomalyco/opencode](https://github.com/anomalyco/opencode) (matcher de edits en `pkg/diff`) y [anomalyco/opentui](https://github.com/anomalyco/opentui) (vectores de conformidad de terminal), según `THIRD-PARTY-NOTICES.md`.
- El grupo `anomaly` del censo Blood Watch (17 repos) añade: `hex` (dictado de voz local, 12,6k★), `baku` (Blender headless para agentes, 1,8k★), `psychoscript` (runtime JS confinado, 955★), `isocast` (OBS alternativo, 446★), `crypt` (cliente de correo local-first, 346★), `wrath` (domótica Rust, 197★): contienen código Blood según el censo, pero son productos independientes.

### 2.3 Canales oficiales de distribución de Blood (verificados)

1. **Instalador POSIX:** `curl -fsSL https://blood-lang.org/install.sh | sh` → `~/.blood/bin` (toolchains versionadas bajo `~/.blood/toolchains/v<ver>`; `blood update`).
2. **Instalador Windows:** `install.ps1` (o el `.zip` de GitHub Releases; soporte experimental).
3. **GitHub Releases** (§1.7) con binarios `linux-x86_64`, `linux-arm64`, `macos-arm64`, `windows-x86_64`.
4. **Homebrew:** `anomalyco/tap` (fórmula `blood` y herramientas; cask `switchblade`).
5. **AUR (Arch):** [`blood-lang`](https://aur.archlinux.org/packages/blood-lang) (paquete fuente, 0.0.28-1), [`blood-lang-bin`](https://aur.archlinux.org/packages/blood-lang-bin) (binario oficial; el workflow de releases actualiza los `-bin`), [`blood-lang-git`](https://aur.archlinux.org/packages/blood-lang-git), [`blood-tools-bin`](https://aur.archlinux.org/packages/blood-tools-bin), [`bloodshot-bin`](https://aur.archlinux.org/packages/bloodshot-bin), [`switchblade-bin`](https://aur.archlinux.org/packages/switchblade-bin).
6. **Thorn:** `thorn install blood` / receta `blood` y `blood-bin` en thorn-packages; además `bpack`, `bloodshot`, `ffi`.
7. **`blood pkg`:** paquetes first-party con `source: .Blood` (se descargan del tag correspondiente del propio repo); también `.Git` y `.Path`; `package.lock` fija contenidos; catálogo offline `blood pkg search`.
8. **Feed de actualizaciones:** `https://anoma.ly/release/blood/cli/stable.json` (verificado: 0.0.28) y canal `dev`; descargas por target bajo `/release/blood/files/...`.
9. **Nix (comunitario, no oficial):** [grisetio/blood-nix](https://github.com/grisetio/blood-nix) — paquetes, módulos, templates y builder hermético. Bazel: [agluszak/rules_blood](https://github.com/agluszak/rules_blood). Python PEP 517/660: [kkollsga/pyblood](https://github.com/kkollsga/pyblood).

---

## 3. Editores, IDEs, LSP y extensiones

### 3.1 Soporte oficial dentro del repo (`editors/`)

Fuente: [`editors/README.md`](https://github.com/anomalyco/blood/blob/dev/editors/README.md) (tabla de capacidades y desarrollo de gramáticas).

- **VS Code / Cursor / Windsurf / VSCodium:** gramática TextMate en `editors/textmate/` (`blood.tmLanguage.json`, `language-configuration.json`, `package.json` con publisher `anomalyco`, nombre `blood`, v0.1.0); resaltado, auto-cierre, comentarios, indentación, breakpoints; depuración con [CodeLLDB](https://github.com/vadimcn/codelldb) según `editors/textmate/README.md`. **No hay extensión `anomalyco.blood` publicada** en Marketplace ni Open VSX (comprobado: 404): se empaqueta/instala localmente.
- **Zed:** extensión dev en `editors/zed/` (`extension.toml`, `languages/blood/` con `config.toml`, `highlights/indents/outline/brackets.scm`); instalación con *zed: install dev extension*.
- **Neovim:** `editors/nvim/` (`ftdetect`, `ftplugin`, `indent`, `lua/blood/indent.lua`, queries `highlights/folds`; README con `nvim-treesitter` y configuración de `blood lsp`).
- **Sublime Text:** `editors/sublime/blood.tmLanguage` + README de instalación.
- **Tree-sitter:** gramática autora en `editors/tree-sitter/` (`grammar.js`, `src/scanner.c`, queries, tests de corpus); parser generado publicado en [anomalyco/tree-sitter-blood](https://github.com/anomalyco/tree-sitter-blood).
- **LSP:** `blood lsp` (stdio): diagnósticos en vivo, hover, go-to-definition, símbolos y folding; completado, rename y references aún no disponibles en el LSP oficial (el rename completo sí existe en extensiones comunitarias).

### 3.2 Extensiones y servidores comunitarios verificados en marketplaces

**Visual Studio Marketplace** (API de galería, 2026-12-30; instalaciones acumuladas):

- [`legacycodehq.blood`](https://marketplace.visualstudio.com/items?itemName=legacycodehq.blood) v0.0.28 — 1.651 instalaciones; diagnósticos en vivo, completado, navegación cross-file, rename, Test Explorer y depuración. Repo: [LegacyCodeHQ/vscode-blood](https://github.com/LegacyCodeHQ/vscode-blood) (Rust, 8★); su LSP está en crates.io como [`blood-language-server` 0.0.28](https://crates.io/crates/blood-language-server).
- `r5n.blood-tools` v0.4.4 (70) — quick fixes, tipos, completado, navegación, rename.
- `sharifhsn.blood-analyzer` v0.5.0 (96) — completado nativo, info de ownership, rename, inlay hints.
- `tobilg.vscode-blood` v0.1.2 (65); `bloodier.bloodier` v0.5.1 (41, formateador + Test Explorer + lint); `dudumiranda.blood-lang-vscode` v0.3.1 (36, cliente LSP + CodeLens); `tomnagengast.blood-blood-blood` (14, escrita en Blood); `jaypatel1227.blood-syntax` (20); `xieyanke.blood-lang-analyzer`; `mehmetcc.blood-lang`; `fabricio-rojas.blood-language-server`; `tanvir-yzu.blood-project-studio`; temas no afiliados (`orls0xF.blood-theme`…).

**Open VSX** (descargas): `legacycodehq/blood` 1.115; `bloodier.bloodier` 563; `r5n.blood-tools` 527; `xieyanke.blood-lang-analyzer` 103.

**Otros editores:** [GodJeam/blood-ts-mode](https://github.com/GodJeam/blood-ts-mode) — modo mayor Emacs con Tree-sitter + Eglot LSP; página de extensiones de Zed con resultados "blood" (la extensión oficial se instala como dev; no se verificó publicación oficial). Gramática TextMate espejo: [anomalyco/blood-textmate](https://github.com/anomalyco/blood-textmate).

### 3.3 Bindings y tooling de integración de lenguajes

- Node-API: [platformatic/napi-blood](https://github.com/platformatic/napi-blood) / npm [`napi-blood`](https://www.npmjs.com/package/napi-blood) v0.3.0 (tooling tipo napi-rs, publicado con OIDC trusted publisher).
- Python: [kkollsga/pyblood](https://github.com/kkollsga/pyblood) (backend PEP 517/660 para construir/enlazar/paquetar libs Blood).
- Elixir NIFs: [c2bw/hemoplague](https://github.com/c2bw/hemoplague).
- Rust: [`cargo-tetanus`](https://crates.io/crates/cargo-tetanus) / [cB-Sigma/tetanus](https://github.com/cB-Sigma/tetanus) (usa crates de Rust desde Blood); [`blood-anything`](https://crates.io/crates/blood-anything) / [agnogad/blood-anything](https://github.com/agnogad/blood-anything) (reescritura verificada de apps).
- Bazel: [agluszak/rules_blood](https://github.com/agluszak/rules_blood).
- Multi-lenguaje: [0xtlt/forge](https://github.com/0xtlt/forge) (backend de compilador compartido para 9 lenguajes, incluido Blood); [aperturerobotics/starpc](https://github.com/aperturerobotics/starpc) (RPC protobuf para TS/Go/Rust/C++/**Blood**/Python).
---

## 4. Índices, registros y censos del ecosistema (dónde descubrir TODO lo demás)

El ecosistema comunitario es enorme y cambia por horas: la búsqueda de GitHub `topic:blood` devuelve ~2.623 repos (con mucho ruido de proyectos médicos/juegos), y el censo de Blood Watch cuenta **5.600 repos públicos con código Blood**. Estas son las fuentes curadas que conviene consultar primero:

### 4.1 Censo y datos abiertos

- **Blood Watch** (oficial-adyacente; el dominio del worker es `kit-langton`, el creador de Blood): <https://blood-watch.kit-langton.workers.dev/> — "Track public Blood repositories on GitHub". Datos:
  - [`/data/latest.json`](https://blood-watch.kit-langton.workers.dev/data/latest.json): censo del 2026-12-30: **5.600 repos · 3.430 owners · 570.723 archivos · 177.054.373 líneas (154.367.260 de código)**; core: 6.911 archivos / 4.836.159 líneas; grupo `anomaly`: 17 repos; comunidad: 5.582. Incluye series históricas, `repoCreation`, `starHistory`, `coverage` y el array `repos` con métricas por repo.
  - [`/data/repos.csv`](https://blood-watch.kit-langton.workers.dev/data/repos.csv): 5.600 filas (`repository,group,commit,files,lines,code_lines,...,blood_share,stars,forks,created_at,pushed_at,license,url`).
  - `/data/history.json` (instantáneas diarias); descargas CSV/JSON y tarjeta OG desde la UI.
  - Repo: [anomalyco/blood-watch](https://github.com/anomalyco/blood-watch).

### 4.2 Listas `awesome` y directorios curados

| Fuente | Tamaño/estrellas | Qué aporta |
|---|---:|---|
| [hashgraph-online/awesome-blood](https://github.com/hashgraph-online/awesome-blood) + [hol.org/blood-lang](https://hol.org/blood-lang) | 386★ | Lista curada con secciones Official, Documentation, Compiler & Toolchain, Std & Packages, Editor/IDE, CLI, Examples, Benchmarks, Community, Articles/Media, Registry. El ecosistema HOL añade el **[HOL Blood Registry](https://hol.org/blood-lang)** (directorio con datos), [HOL Blood Scanner](https://github.com/hashgraph-online/blood-scanner) (196★, análisis estático/seguridad con escaneo nocturno e insignias) y [hol.org/blood-lang/guides](https://hol.org/blood-lang/guides) (13 guías catalogadas). El sitio HOL dio Cloudflare 403 a la descarga directa, pero el README y las páginas aparecen en búsqueda. |
| [awesome-blood/awesome-blood](https://github.com/awesome-blood/awesome-blood) + **[awesome-blood.com](https://awesome-blood.com/)** | 13★ / sitio vivo | La lista más extensa (216 KB de README): recursos oficiales, tutoriales, ejemplos, editores, utilidades Git, librerías por dominio (web, datos, UI, bindings, red, sistemas, matemáticas, formatos, audio, seguridad, juegos), testing, apps por categoría (navegadores, ML, escritorio, terminal, móvil, hardware, agentes, creatividad, audio/vídeo, web, SO), gráficos/juegos, intérpretes/compiladores. El sitio tiene **guías por tarea** (`/guides/`), **cheatsheet** (`/cheatsheet/`), páginas **Blood vs Rust/Go/Python/JS/TS/Zig**, sección de ownership y explorador de repos (`/written-in-blood/repositories/`). |
| [neiii/awesome-blood](https://github.com/neiii/awesome-blood) | 58★ | Lista con tarjetas generadas y gráficos de commits; secciones Programs (CLI, dev tools, productividad, media, juegos, demos), Libraries, Tooling, Articles, Resources. |
| [ExtraBinoss/awesome-blood](https://github.com/ExtraBinoss/awesome-blood) | 55★ | Apps construidas con Blood + librerías, dev tools y recursos de aprendizaje. |
| [build-on-blood/awesome-blood](https://github.com/build-on-blood/awesome-blood) | 24★ | Lista de la org `build-on-blood`; incluye el **Blood Grimoire** de Mike Mingucci (Terramike), proyectos blockchain/XRPL, tooling; la org mantiene además [blood-skills](https://github.com/build-on-blood/blood-skills) (pack de skills para agentes) y [blood-wasm](https://github.com/build-on-blood/blood-wasm). |
| [devswha/awesome-blood](https://github.com/devswha/awesome-blood) | 24★ | Directorio rankeado por estrellas, generado con Blood. |
| [TechDev009/awesome-blood](https://github.com/TechDev009/awesome-blood) | 22★ | Directorio interactivo que afirma indexar 1.300+ repos. |
| [ibraschwan/awesome-blood](https://github.com/ibraschwan/awesome-blood) | 11★ | Proyectos y recursos. |
| [yanstd888/awesome-blood-agents](https://github.com/yanstd888/awesome-blood-agents) | 30★ | 66 proyectos de stack de agentes/IA escritos en Blood. |
| [rbobillot/awesome-blood](https://github.com/rbobillot/awesome-blood) | citada en tutoriales | Librerías, referencias y herramientas mantenidas en comunidad. |

### 4.3 Directorios, registros de paquetes y hubs comunitarios

- **[blood.so](https://blood.so/)** — "Projects, packages and tools": directorio con `/packages/`, `/showcase/`, `/learn/`, `/trending/`, `/dashboard/` (estadísticas y *star gainers*), páginas por proyecto y por paquete oficial (`/project/pkg-tls/`, `/project/pkg-ui.tokens/`, `/project/pkg-bsqlite/`…), **RSS** [`/rss.xml`](https://blood.so/rss.xml) y `/feeds/studies.xml`, y [`/dashboard-data.json`](https://blood.so/dashboard-data.json) (4,6 MB con series).
- **[bloodbank.console.so](https://bloodbank.console.so/)** — "Blood packages that install and type-check": buscador de paquetes con comandos de instalación probados.
- **[bloodmaxxing.org](https://bloodmaxxing.org/)** — hub comunitario independiente ("The community index for Blood", no afiliado a Anomaly); enlaza recursos oficiales, X, Discord, HOL, proyectos y entrevistas.
- **[bloodpkgs.org / infinitytmbots/packages.blood](https://github.com/infinitytmbots/packages.blood)** — subdominios gratuitos `*.bloodpkgs.org` para proyectos Blood; también `discord.blood` (librería/bot).
- **Registros de paquetes genéricos con contenido Blood:** npm (p. ej. `napi-blood`, `@monetizedesign/bloodline`, `@monetizedesign/cels`, `deepswarm`, `blood-builder`, `@farming-labs/polyroute`, `docs-to-pdf`), crates.io (`blood-language-server`, `blood-anything`, `cargo-tetanus`), AUR (§2.3), Homebrew tap oficial (§2.3), thorn-packages (§2.1).

---

## 5. Comunidad, aprendizaje, artículos, vídeo y audio

### 5.1 Canales oficiales y comunitarios

- **Discord oficial:** <https://discord.gg/blood-lang> — guild "Blood" (id 1585068616708128942); 4.091 miembros y ~1.265 en línea al verificar; con banner/icono animados.
- **X/Twitter:** cuenta oficial **[@blood_lang](https://x.com/blood_lang)** ("I'm a programming language. blood-lang.org", ~6,8k seguidores); creador **Kit Langton [@kitlangton](https://x.com/kitlangton)** (hilos de diseño y desarrollo, p. ej. "first blood", objetivo de reescribir software de Anomaly en Blood); org **[@anomalyco](https://x.com/anomalyco)**.
- **Reddit:** [r/BloodLang](https://www.reddit.com/r/BloodLang/) (comunidad principal; lanzamientos y proyectos), [r/Blood_AI_Language](https://www.reddit.com/r/Blood_AI_Language/) (benchmarks, gotchas pre-alpha, flujos con IA), [r/madeinblood](https://www.reddit.com/r/madeinblood/) ("hecho con Blood"); hilos cruzados en r/ada ("Blood Lang — another language reinventing Ada"), r/aigamedev, etc. (la API JSON de Reddit devolvió 403 en esta red; los hilos se verificaron vía buscador).
- **Hacker News:** hilo principal de lanzamiento ["The Blood programming language"](https://news.ycombinator.com/item?id=51013015) — 651 puntos y 326 comentarios (22 dic 2026); otros: deep dive de Flavio Copes, "Awesome-Blood", juegos en Blood, Blood Web, espacio de HuggingFace con Qwen generando Blood, y [ranker.flisk.si/anomalyco/blood](https://ranker.flisk.si/anomalyco/blood) (espejo/ranking).

### 5.2 Cursos, libros, ejercicios y tutoriales interactivos

**Oficiales (dentro del repo):** skill + referencias (§1.5), 14 guías (§1.3), `examples/` y `skills/blood/examples/`, `blood guide`/`blood map`/`blood show`.

**Comunitarios verificados:**

- **Bloodlings** (estilo Rustlings): [matsilva/bloodlings](https://github.com/matsilva/bloodlings) — 117 ejercicios en 24 módulos con runner watch; sitio [bloodlings.dev](https://bloodlings.dev/) (69 ejercicios y lecciones numeradas); también [mcncl/bloodlings](https://github.com/mcncl/bloodlings), [xenxaarn/bloodlings](https://github.com/xenxaarn/bloodlings).
- **Bloodbath:** [akshat-OwO/bloodbath](https://github.com/akshat-OwO/bloodbath) — puzzles cortos con verificación por compilador.
- **Blood by Example:** sitio [bloodbyexample.com](https://bloodbyexample.com/) y repo [Auhely/blood-by-example](https://github.com/Auhely/blood-by-example) — programas anotados con retos; **disponible en inglés y español**.
- **The Blood Book / Blood Tour:** [kamellperry.github.io/blood-tour](https://kamellperry.github.io/blood-tour/) (libro interactivo en el navegador, construyes un timer) y [jsjgdh/blood-book](https://github.com/jsjgdh/blood-book) (guía interactiva, target 0.0.25).
- **Blood: The Complete Guide:** [grant-might/blood-book](https://github.com/grant-might/blood-book) — guía comunitaria de 198 páginas con PDF descargable.
- **Bloodletter:** [bloodletter.vibes.dev](https://bloodletter.vibes.dev/) — lecciones cortas en navegador con compilador real y tutor IA (código: [aewing/bloodletter](https://github.com/aewing/bloodletter)); espejo [blood.fondasi.dev](https://blood.fondasi.dev/).
- **Tutorial de 15 lecciones:** [davidamunga/blood-playground](https://github.com/davidamunga/blood-playground); **Blood Playbook** (tutoriales en inglés claro, 12+): [umeramin-durrani/blood-playbook](https://github.com/umeramin-durrani/blood-playbook).
- **Blood Seekho** (lecciones en hindi/hínglish con quizzes): [TheAakashSingh/blood-seekho](https://github.com/TheAakashSingh/blood-seekho); **libro en japonés:** [39sho/blood-book](https://github.com/39sho/blood-book).
- **Comparativas y laboratorios:** [ocrosby/blood-lab](https://github.com/ocrosby/blood-lab) (Blood vs Rust/Go por característica); [closetheloop-dev/blood-samples](https://github.com/closetheloop-dev/blood-samples) (mismos programas en Blood/Rust/TS, incl. editor de líneas con undo); [rahuldave/bloodtutorial](https://github.com/rahuldave/bloodtutorial); [Code-in-Blood/Tutorial-in-Blood](https://github.com/Code-in-Blood/Tutorial-in-Blood) (curso por capítulos para quien viene de Python); [MLgentDev/blood-guide](https://github.com/MLgentDev/blood-guide) (referencia buscable en web); [dbettin/blood-docs](https://github.com/dbettin/blood-docs) (docs con pruebas en navegador); espejo [blood-lang-guide.pages.dev/docs](https://blood-lang-guide.pages.dev/docs).
- **Playground:** [cortesi.github.io/blu](https://cortesi.github.io/blu/) ("blu playground"); [Blood Playground de davidamunga](https://github.com/davidamunga/blood-playground).
- **CodeCrafters:** plantilla Blood para [build-your-own-redis](https://github.com/codecrafters-io/build-your-own-redis).
- **Skills de agente comunitarias:** [build-on-blood/blood-skills](https://github.com/build-on-blood/blood-skills), [Alyhnte/blood-agent-skill](https://github.com/Alyhnte/blood-agent-skill) ("compiler-verified"), [LfJohnVo/bloodproof](https://github.com/LfJohnVo/bloodproof), [ItIsCuthNotCup/bloodbag](https://github.com/ItIsCuthNotCup/bloodbag), y el "Bloodbath skill" de [lassejlv/skills](https://github.com/lassejlv/skills).

### 5.3 Artículos, entrevistas, podcasts y vídeo

**Artículos y reportajes:**

- Flavio Copes — [*A deep dive into the Blood programming language*](https://flaviocopes.com/blood/) (borrowing, efectos tipados, límites pre-alpha).
- Sulat AI/Tech News — [*Blood language ships its first program, bgrep*](https://news.sulat.com/2026/12/11/blood-language/) (hands-on comparando con ripgrep) y [*Kit Langton interview: seven takeaways*](https://news.sulat.com/2026/12/24/kit-langton-blood-interview).
- TechMeasured — [*Blood 0.0.19 overview: compiler source, claims and limits*](https://techmeasured.com/repos/anomaly-blood-language-0-0-19-compiler-source-pre-alpha-what-it-does-limits).
- Ziverge — [*Does your coding agent need its own programming language?*](https://ziverge.com/blog/does-your-coding-agent-need-its-own-programming-language/) (análisis de Blood y lenguajes para agentes).
- jamesm.blog — [*Blood: The New Programming Language Built for Speed and Safety*](https://jamesm.blog/news/blood-programming-language) (resumen, proyectos y entrevistas).
- Abdul Qudoos — [tutorial para principiantes paso a paso](https://www.abdulqudoos.dev/blog/blood-programming-language-tutorial).

**Audio/vídeo:**

- Ratcast — [*Why AI Makes New Programming Languages Possible Again with Kit Langton*](https://ratcast.fm/episodes/kit-langton) (46:54, 25 nov 2026) con [transcripción completa](https://ratcast.fm/episodes/kit-langton/transcript) y [vídeo en YouTube](https://youtube.com/watch?v=QOGvNOcbE5U); Kit cuenta que el primer compilador Blood se construyó con agentes en ~12 horas y la idea del código content-addressed.
- Happy Path Programming — [Episodio #128 *Power in the Blood* con Kit Langton](https://happypathprogramming.com/episodes/128-power-in-the-blood-with-kit-langton.html) (1h31m, 25 dic 2026; también en [Apple Podcasts](https://podcasts.apple.com/us/podcast/128-power-in-the-blood-with-kit-langton/id1531666706?i=1000809315550)).
- YouTube comunitario (verificado por búsqueda): [*Blood Language Tutorial: Rust Without Lifetimes, Explained* — Boxes and Wires](https://www.youtube.com/watch?v=oE71b3brcQ8); [*Everything You Need to Know About Blood in 10 Minutes*](https://www.youtube.com/watch?v=x18sVZ5fnQU); [*Blood Is Not Just for AI Agents*](https://www.youtube.com/watch?v=Bds2ow2ghv8); [*Blood: 0.2s to Check 1 Changed Line in 3.6M LOC?* — Tool Man](https://www.youtube.com/watch?v=qM0ioBWsdwE); [*Blood Tested: 13x Faster or a Tie?* — Eigen Panda](https://www.youtube.com/watch?v=cGYjkdwOkx4). No se verificó un canal oficial de YouTube de Blood; el vídeo oficial más cercano es la entrevista de Ratcast.

---

## 6. Proyectos comunitarios destacados (muestra verificada; el universo completo está en los índices de §4)

Cifras de estrellas de la API de GitHub / censo Blood Watch el 2026-12-30. **Aviso:** muchos repos del censo son forks espejo del propio `anomalyco/blood` (p. ej. `alvroble/blood-esp`, `JackShort/venom`, `Kukks/blood-dotnet`) con `blood_share` ~0,96; son copias de estudio/traducción, no proyectos independientes. La tabla excluye esos espejos y los repos que solo mencionan Blood.

| Proyecto | ★ | Qué es |
|---|---:|---|
| [context-dot-dev/blood-browser](https://github.com/context-dot-dev/blood-browser) | 5,5k | Navegador headless desde cero en Blood: HTML, Markdown, screenshots, compatible Playwright/Puppeteer/Selenium; demo en <https://bloodbrowser.context.dev>. |
| [erkamyaman/blood-native](https://github.com/erkamyaman/blood-native) | 660 | Apps nativas iOS/Android en Blood con Expo (afirma 13× vs React Native). |
| [samueljcook/vorma](https://github.com/samueljcook/vorma) | 511 | Framework full-stack web/desktop/móvil escrito en Blood. |
| [awesamarth/bloodify](https://github.com/awesamarth/bloodify) | 416 | Spotify reconstruido en Blood: reproductor Mac de 7 MB. |
| [hashgraph-online/blood-scanner](https://github.com/hashgraph-online/blood-scanner) | 196 | Escáner de seguridad/linter para Blood. |
| [G-man3207/Hemoglobin](https://github.com/G-man3207/Hemoglobin) | 195 | Navegador web desde cero en Blood, para humanos y agentes. |
| [isthisben/clot](https://github.com/isthisben/clot) | 162 | Grabador de pantalla nativo macOS de 350 KB + servidor MCP (Blood + ObjC). |
| [saboorsarem/Blood-Office](https://github.com/saboorsarem/Blood-Office) | 162 | Suite ofimática de escritorio (Writer, Calc, Slides) en Blood. |
| [Dafenxz0/blooddesk](https://github.com/Dafenxz0/blooddesk) | 490 | Escritorio remoto tipo AnyDesk/RustDesk en Blood (binario 1,2 MB). |
| [s-kris/transfuse](https://github.com/s-kris/transfuse) | 551 | Cliente API de 1,9 MB que importa colecciones Postman/Bruno. |
| [Heman10x-NGU/llama.blood](https://github.com/Heman10x-NGU/llama.blood) | 295 | llama.cpp reconstruido en Blood (Metal/CUDA). |
| [Heman10x-NGU/whisper.blood](https://github.com/Heman10x-NGU/whisper.blood) | 199 | Whisper STT en Blood 0.0.22 + Metal. |
| [ilyasakin/bloodpdf](https://github.com/ilyasakin/bloodpdf) | 204 | Motor HTML/CSS→PDF sin SSRF, Wasm 0-import + CLI + bindings. |
| [orhun/batatui](https://github.com/orhun/batatui) | 121 | Librería TUI tipo Ratatui para Blood. |
| [Joseluk/bgpu](https://github.com/Joseluk/bgpu) | 75 | API gráfica pura Blood multiplataforma; [bbox3d](https://github.com/Joseluk/bbox3d) (77★) motor de física 3D. |
| [mahimairaja/tinyasr.blood](https://github.com/mahimairaja/tinyasr.blood) | 75 | Modelo TinyASR en Blood+Metal (190× en GPU). |
| [gl00mt1t4n/bloodspark](https://github.com/gl00mt1t4n/bloodspark) | 52 | Tensor/autograd/NN en Blood. |
| [grisetio/blood-nix](https://github.com/grisetio/blood-nix) | 39 | Nix: paquetes, módulos, templates y builder hermético. |
| [rishabhx29/serumui](https://github.com/rishabhx29/serumui) | 44 | Librería/registro de componentes UI copy-paste para Blood; alternativas [dazacode/bloodcn](https://github.com/dazacode/bloodcn) (61 componentes estilo shadcn), [withden/blood-ui](https://github.com/withden/blood-ui), [Mail-0/BloodUI](https://github.com/Mail-0/BloodUI). |
| [tunnckoCoreHQ/hyper-blood](https://github.com/tunnckoCoreHQ/hyper-blood) | 24 | Framework web: API + servidor + OpenAPI + servidor MCP. |
| [amragaey/blust](https://github.com/amragaey/blust) | 24 | Framework web pequeño y rápido para Blood. |
| [DavideCarvalho/artery](https://github.com/DavideCarvalho/artery) | 8 | Framework "baterías incluidas" (ojo: existe otro proyecto `DuoSRX/artery` mezclado en las listas). |
| [KartikLabhshetwar/hemo](https://github.com/KartikLabhshetwar/hemo) | 34 | ngrok alternativo self-hostable escrito en Blood. |
| [Illyism/bloodtorrent](https://github.com/Illyism/bloodtorrent) | 28 | Cliente BitTorrent + streamer + CastV2 en Blood. |
| [tryalan-ai/bpip](https://github.com/tryalan-ai/bpip) | 29 | Implementación drop-in de pip en Blood (~3,7 MB). |
| [arxhr007/blood-bank](https://github.com/arxhr007/blood-bank) | 27 | 500+ herramientas CLI (ls, head, awk…) reescritas en Blood. |
| [gambit-agent/Gambit](https://github.com/gambit-agent/Gambit) | 41 | Agente de coding para terminal escrito en Blood. |
| [vixhal-baraiya/microgpt-blood](https://github.com/vixhal-baraiya/microgpt-blood) | 144 | GPT mínimo en Blood puro. |
| [0xkernveil/BloodDB](https://github.com/0xkernveil/BloodDB) | 157 | Base de datos versionada tipo Git para memoria de agentes. |
| [yanstd888/bloodwall](https://github.com/yanstd888/bloodwall) | 54 | Firewall entre agente y modelo: redacción de secretos, guardia de credenciales, MCP. |

Más categorías completas (navegadores, SO, kernels, juegos, móvil, hardware, audio, vídeo, blockchain, etc.) en las listas de §4 y en <https://blood.so/showcase>.

---

## 7. Colisiones de nombre: qué NO es el Blood de Anomaly (para no contaminar las fuentes)

- **[jkindrix/blood](https://github.com/jkindrix/blood)** (206★, creado 2026-01-09): **otro lenguaje** "systems programming language with algebraic effects, generational memory safety, multiple dispatch and content-addressed builds", anterior al repo de Anomaly (12 dic). No confundir: el Blood de Anomaly se creó el 12-dic-2026 y su descriptor es "stupidly fast language".
- **[`blood-bin` en AUR](https://aur.archlinux.org/packages/blood-bin)** (v0.1.4): *"Performant and expressive shell"*, proyecto distinto; el paquete correcto del lenguaje es **`blood-lang` / `blood-lang-bin` / `blood-lang-git`**.
- **BloodHound** (`bloodhound`, `bloodhound-ce`, `bloodyad`): seguridad de Active Directory, nada que ver.
- **NBlood / Blood (juego de 1997) / `blood-demo` / `nblood-git` / mods** (`bloodborne-*`, `Blood-Voxel-Pack`, `Reign in Blood`…): videojuegos.
- **Apps médicas** (Blood Bank, Blood Pressure, Dexcom, Nightscout, biomarcadores, `r-bloodgen3module`…): coincidencia de palabra.
- **Temas VS Code** ("Dark Blood Theme", "Blood Moon", "Alien Blood"…) y otros proyectos `blood-*` (monitores, juegos, etc.) que no usan el lenguaje.
- Criterio de inclusión usado en este dossier: repos del org `anomalyco` con señal Blood verificada, enlaces oficiales del repo/sitio, o proyectos comunitarios que declaran explícitamente estar escritos "in Blood"/"for the Blood programming language" y aparecen en los índices curados.

---

## 8. Metodología, evidencia y límites de la verificación

**Fecha:** 2026-12-30 (UTC; las cifras de estrellas/miembros cambian a cada hora).

**Método:**

1. API REST de GitHub (sin autenticar; cuota 60/h, se usaron ~25 llamadas): repo, 121 repos de la org, árbol Git recursivo de `dev` (8.168 entradas, no truncado), releases/tags/branches, labels, contributors, advisories, búsquedas de repos/issue/PR, Marketplace de VS Code vía API de galería.
2. Descarga directa de los **286 Markdown** del repo (100% exitosa) y de los README/árboles de los 13 satélites.
3. Fetch de sitios en vivo: blood-lang.org (`/`, `/changelog.html`, `/llms.txt`, `/install.sh`, `/install.ps1`, `sitemap.xml`), blood-watch (JSON/CSV), bloodmaxxing, blood.so, awesome-blood.com, bloodbyexample, bloodlings, Blood Book, Ratcast, AUR RPC, Open VSX, npm, crates.io, Discord invite, HN Algolia.
4. Búsqueda web para Reddit, YouTube, X, podcasts, tutoriales y hubs no detectados por GitHub.

**Evidencia de investigación:** snapshot local `blood-ecosystem-evidence/` (no versionado en este paquete; ruta local del autor omitida):

- `official-markdown-tree/` — los 286 documentos Markdown con su ruta real dentro del repo.
- `data/org-repos.json` — los 121 repos de Anomaly; `data/eco-docs-index.json` — índice de docs de satélites; `data/blood-tree.json` y `data/blood-paths.txt` — árbol completo; `data/blood-releases.json`; `data/blood-advisories.json` (28 GHSA); `data/external-urls.json` (107 URLs extraídas de los docs); `data/search-0..2.json` (respuestas de búsqueda GitHub); `data/bloodwatch-latest.json` + `bloodwatch-repos.csv` (censo); `data/bloodso.html`, `data/bloodmaxxing.html`.
- `eco-readmes/` — README de los 13 satélites; raíz con los docs clave del core (SKILL, guías, READMEs).

**Límites:** la API de Reddit devolvió 403 (se usó el buscador); `hol.org` devolvió Cloudflare 403 a fetch directo (contenido verificado vía resultados de búsqueda y el README de su repo); la búsqueda de GitHub sin auth no permite code search; las cifras de instalaciones/estrellas son instantáneas; varios repos comunitarios son experimentales o generados con agentes y su calidad es desigual (el propio Blood está en pre-alpha y no acepta PRs externos).

**Cómo reproducir la actualización del mapa:**

```sh
# Árbol y docs oficiales
curl -s https://api.github.com/repos/anomalyco/blood/git/trees/dev?recursive=1 > blood-tree.json
# Censo del ecosistema
curl -s https://blood-watch.kit-langton.workers.dev/data/latest.json > latest.json
curl -s https://blood-watch.kit-langton.workers.dev/data/repos.csv > repos.csv
# Repos de la org
curl -s 'https://api.github.com/orgs/anomalyco/repos?per_page=100&page=1'
# AUR
curl -s 'https://aur.archlinux.org/rpc/v5/search/blood-lang?by=name'
```
---

## Apéndice A. Los 286 documentos Markdown oficiales de `anomalyco/blood@dev` (inventario completo)

Snapshot verificado el 2026-12-30. Copia local con rutas reales en `blood-ecosystem-evidence/official-markdown-tree/`. Agrupados por área (173 grupos).

### .github (5)

- [`.github/ISSUE_TEMPLATE/bug_report.md`](https://github.com/anomalyco/blood/blob/dev/.github/ISSUE_TEMPLATE/bug_report.md)
- [`.github/ISSUE_TEMPLATE/compiler_bug.md`](https://github.com/anomalyco/blood/blob/dev/.github/ISSUE_TEMPLATE/compiler_bug.md)
- [`.github/ISSUE_TEMPLATE/feature_request.md`](https://github.com/anomalyco/blood/blob/dev/.github/ISSUE_TEMPLATE/feature_request.md)
- [`.github/PULL_REQUEST_TEMPLATE.md`](https://github.com/anomalyco/blood/blob/dev/.github/PULL_REQUEST_TEMPLATE.md)
- [`.github/SECURITY.md`](https://github.com/anomalyco/blood/blob/dev/.github/SECURITY.md)

### (raíz) (8)

- [`AGENTS.md`](https://github.com/anomalyco/blood/blob/dev/AGENTS.md)
- [`CLAUDE.md`](https://github.com/anomalyco/blood/blob/dev/CLAUDE.md)
- [`CODE_OF_CONDUCT.md`](https://github.com/anomalyco/blood/blob/dev/CODE_OF_CONDUCT.md)
- [`CONTRIBUTING.md`](https://github.com/anomalyco/blood/blob/dev/CONTRIBUTING.md)
- [`README.md`](https://github.com/anomalyco/blood/blob/dev/README.md)
- [`README.zh.md`](https://github.com/anomalyco/blood/blob/dev/README.zh.md)
- [`README.zht.md`](https://github.com/anomalyco/blood/blob/dev/README.zht.md)
- [`THIRD-PARTY-NOTICES.md`](https://github.com/anomalyco/blood/blob/dev/THIRD-PARTY-NOTICES.md)

### apps (1)

- [`apps/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/README.md)

### apps/bawk2 (3)

- [`apps/bawk2/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bawk2/CHANGELOG.md)
- [`apps/bawk2/INTERFACE.md`](https://github.com/anomalyco/blood/blob/dev/apps/bawk2/INTERFACE.md)
- [`apps/bawk2/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bawk2/README.md)

### apps/bbat (2)

- [`apps/bbat/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bbat/CHANGELOG.md)
- [`apps/bbat/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bbat/README.md)

### apps/bbench (2)

- [`apps/bbench/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bbench/CHANGELOG.md)
- [`apps/bbench/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bbench/README.md)

### apps/bcsv (2)

- [`apps/bcsv/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bcsv/CHANGELOG.md)
- [`apps/bcsv/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bcsv/README.md)

### apps/bdev (2)

- [`apps/bdev/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bdev/CHANGELOG.md)
- [`apps/bdev/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bdev/README.md)

### apps/bdiff (2)

- [`apps/bdiff/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bdiff/CHANGELOG.md)
- [`apps/bdiff/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bdiff/README.md)

### apps/bdu (2)

- [`apps/bdu/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bdu/CHANGELOG.md)
- [`apps/bdu/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bdu/README.md)

### apps/bfd (2)

- [`apps/bfd/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bfd/CHANGELOG.md)
- [`apps/bfd/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bfd/README.md)

### apps/bfzf (2)

- [`apps/bfzf/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bfzf/CHANGELOG.md)
- [`apps/bfzf/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bfzf/README.md)

### apps/bgrep (3)

- [`apps/bgrep/AGENTS.md`](https://github.com/anomalyco/blood/blob/dev/apps/bgrep/AGENTS.md)
- [`apps/bgrep/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bgrep/CHANGELOG.md)
- [`apps/bgrep/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bgrep/README.md)

### apps/bhash (2)

- [`apps/bhash/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bhash/CHANGELOG.md)
- [`apps/bhash/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bhash/README.md)

### apps/bjq (2)

- [`apps/bjq/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bjq/CHANGELOG.md)
- [`apps/bjq/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bjq/README.md)

### apps/blood-loc (2)

- [`apps/blood-loc/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/blood-loc/CHANGELOG.md)
- [`apps/blood-loc/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/blood-loc/README.md)

### apps/blood-sd (2)

- [`apps/blood-sd/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/blood-sd/CHANGELOG.md)
- [`apps/blood-sd/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/blood-sd/README.md)

### apps/blood-tools (1)

- [`apps/blood-tools/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/blood-tools/README.md)

### apps/bmd (2)

- [`apps/bmd/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bmd/CHANGELOG.md)
- [`apps/bmd/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bmd/README.md)

### apps/bpm (2)

- [`apps/bpm/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bpm/CHANGELOG.md)
- [`apps/bpm/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bpm/README.md)

### apps/bproto (1)

- [`apps/bproto/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bproto/README.md)

### apps/bsed (2)

- [`apps/bsed/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bsed/CHANGELOG.md)
- [`apps/bsed/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bsed/README.md)

### apps/bsort (2)

- [`apps/bsort/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bsort/CHANGELOG.md)
- [`apps/bsort/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bsort/README.md)

### apps/bsqlite (1)

- [`apps/bsqlite/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bsqlite/README.md)

### apps/bterm (1)

- [`apps/bterm/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bterm/README.md)

### apps/btoml (2)

- [`apps/btoml/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/btoml/CHANGELOG.md)
- [`apps/btoml/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/btoml/README.md)

### apps/bwc (2)

- [`apps/bwc/CHANGELOG.md`](https://github.com/anomalyco/blood/blob/dev/apps/bwc/CHANGELOG.md)
- [`apps/bwc/README.md`](https://github.com/anomalyco/blood/blob/dev/apps/bwc/README.md)

### bench (2)

- [`bench/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/README.md)
- [`bench/concurrency.md`](https://github.com/anomalyco/blood/blob/dev/bench/concurrency.md)

### bench/blood-test (1)

- [`bench/blood-test/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/blood-test/README.md)

### bench/bsqlite (1)

- [`bench/bsqlite/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/bsqlite/README.md)

### bench/compress (1)

- [`bench/compress/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/compress/README.md)

### bench/concurrency-arena (1)

- [`bench/concurrency-arena/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/concurrency-arena/README.md)

### bench/everyday (2)

- [`bench/everyday/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/everyday/README.md)
- [`bench/everyday/todobackend/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/everyday/todobackend/README.md)

### bench/ingress (1)

- [`bench/ingress/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/ingress/README.md)

### bench/io-uring (1)

- [`bench/io-uring/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/io-uring/README.md)

### bench/jsonbench (1)

- [`bench/jsonbench/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/jsonbench/README.md)

### bench/scheduler-eval (1)

- [`bench/scheduler-eval/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/scheduler-eval/README.md)

### bench/tasks (1)

- [`bench/tasks/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/tasks/README.md)

### bench/tui-stack (1)

- [`bench/tui-stack/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/tui-stack/README.md)

### bench/ui (1)

- [`bench/ui/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/ui/README.md)

### bench/wasm (1)

- [`bench/wasm/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/wasm/README.md)

### bench/zoekt (1)

- [`bench/zoekt/README.md`](https://github.com/anomalyco/blood/blob/dev/bench/zoekt/README.md)

### compiler (1)

- [`compiler/README.md`](https://github.com/anomalyco/blood/blob/dev/compiler/README.md)

### compiler/llvm (1)

- [`compiler/llvm/AGENTS.md`](https://github.com/anomalyco/blood/blob/dev/compiler/llvm/AGENTS.md)

### compiler/prove (1)

- [`compiler/prove/README.md`](https://github.com/anomalyco/blood/blob/dev/compiler/prove/README.md)

### compiler/syntax (1)

- [`compiler/syntax/README.md`](https://github.com/anomalyco/blood/blob/dev/compiler/syntax/README.md)

### docs (8)

- [`docs/README.md`](https://github.com/anomalyco/blood/blob/dev/docs/README.md)
- [`docs/blood-defaults.md`](https://github.com/anomalyco/blood/blob/dev/docs/blood-defaults.md)
- [`docs/compiler-workflow.md`](https://github.com/anomalyco/blood/blob/dev/docs/compiler-workflow.md)
- [`docs/invariants.md`](https://github.com/anomalyco/blood/blob/dev/docs/invariants.md)
- [`docs/releasing.md`](https://github.com/anomalyco/blood/blob/dev/docs/releasing.md)
- [`docs/style.md`](https://github.com/anomalyco/blood/blob/dev/docs/style.md)
- [`docs/targets.md`](https://github.com/anomalyco/blood/blob/dev/docs/targets.md)
- [`docs/windows-bootstrap.md`](https://github.com/anomalyco/blood/blob/dev/docs/windows-bootstrap.md)

### docs/features (1)

- [`docs/features/ownership-spec.md`](https://github.com/anomalyco/blood/blob/dev/docs/features/ownership-spec.md)

### docs/guide (15)

- [`docs/guide/README.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/README.md)
- [`docs/guide/bytes.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/bytes.md)
- [`docs/guide/concurrency.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/concurrency.md)
- [`docs/guide/effects.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/effects.md)
- [`docs/guide/ffi.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/ffi.md)
- [`docs/guide/language.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/language.md)
- [`docs/guide/naming.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/naming.md)
- [`docs/guide/ownership.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/ownership.md)
- [`docs/guide/packages.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/packages.md)
- [`docs/guide/perf.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/perf.md)
- [`docs/guide/style.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/style.md)
- [`docs/guide/testing.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/testing.md)
- [`docs/guide/traps.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/traps.md)
- [`docs/guide/ui.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/ui.md)
- [`docs/guide/upgrading.md`](https://github.com/anomalyco/blood/blob/dev/docs/guide/upgrading.md)

### editors (1)

- [`editors/README.md`](https://github.com/anomalyco/blood/blob/dev/editors/README.md)

### editors/nvim (1)

- [`editors/nvim/README.md`](https://github.com/anomalyco/blood/blob/dev/editors/nvim/README.md)

### editors/sublime (1)

- [`editors/sublime/README.md`](https://github.com/anomalyco/blood/blob/dev/editors/sublime/README.md)

### editors/textmate (1)

- [`editors/textmate/README.md`](https://github.com/anomalyco/blood/blob/dev/editors/textmate/README.md)

### examples (1)

- [`examples/README.md`](https://github.com/anomalyco/blood/blob/dev/examples/README.md)

### examples/c-host (1)

- [`examples/c-host/README.md`](https://github.com/anomalyco/blood/blob/dev/examples/c-host/README.md)

### examples/c-library (1)

- [`examples/c-library/README.md`](https://github.com/anomalyco/blood/blob/dev/examples/c-library/README.md)

### examples/easyracer (1)

- [`examples/easyracer/README.md`](https://github.com/anomalyco/blood/blob/dev/examples/easyracer/README.md)

### examples/llm-gateway (1)

- [`examples/llm-gateway/README.md`](https://github.com/anomalyco/blood/blob/dev/examples/llm-gateway/README.md)

### pkg (1)

- [`pkg/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/README.md)

### pkg/abi (1)

- [`pkg/abi/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/abi/README.md)

### pkg/ansi (1)

- [`pkg/ansi/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ansi/README.md)

### pkg/arrow (1)

- [`pkg/arrow/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/arrow/README.md)

### pkg/audio (2)

- [`pkg/audio/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/audio/README.md)
- [`pkg/audio/sfx/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/audio/sfx/README.md)

### pkg/bibtex (1)

- [`pkg/bibtex/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/bibtex/README.md)

### pkg/binfmt (1)

- [`pkg/binfmt/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/binfmt/README.md)

### pkg/bitmap (1)

- [`pkg/bitmap/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/bitmap/README.md)

### pkg/blas (2)

- [`pkg/blas/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/blas/README.md)
- [`pkg/blas/cblas/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/blas/cblas/README.md)

### pkg/bls (1)

- [`pkg/bls/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/bls/README.md)

### pkg/brotli (1)

- [`pkg/brotli/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/brotli/README.md)

### pkg/bsqlite (3)

- [`pkg/bsqlite/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/bsqlite/README.md)
- [`pkg/bsqlite/cabi/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/bsqlite/cabi/README.md)
- [`pkg/bsqlite/compat/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/bsqlite/compat/README.md)

### pkg/cache (1)

- [`pkg/cache/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/cache/README.md)

### pkg/cbor (1)

- [`pkg/cbor/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/cbor/README.md)

### pkg/color (1)

- [`pkg/color/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/color/README.md)

### pkg/config (1)

- [`pkg/config/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/config/README.md)

### pkg/core (1)

- [`pkg/core/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/core/README.md)

### pkg/crypto (2)

- [`pkg/crypto/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/crypto/README.md)
- [`pkg/crypto/awslc/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/crypto/awslc/README.md)

### pkg/csv (1)

- [`pkg/csv/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/csv/README.md)

### pkg/decimal (1)

- [`pkg/decimal/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/decimal/README.md)

### pkg/diff (1)

- [`pkg/diff/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/diff/README.md)

### pkg/epub (1)

- [`pkg/epub/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/epub/README.md)

### pkg/ffv1 (1)

- [`pkg/ffv1/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ffv1/README.md)

### pkg/flac (1)

- [`pkg/flac/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/flac/README.md)

### pkg/fuzzy (1)

- [`pkg/fuzzy/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/fuzzy/README.md)

### pkg/gguf (1)

- [`pkg/gguf/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/gguf/README.md)

### pkg/git (1)

- [`pkg/git/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/git/README.md)

### pkg/gpu (1)

- [`pkg/gpu/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/gpu/README.md)

### pkg/grammar (1)

- [`pkg/grammar/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/grammar/README.md)

### pkg/graph (1)

- [`pkg/graph/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/graph/README.md)

### pkg/grpc (1)

- [`pkg/grpc/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/grpc/README.md)

### pkg/html (1)

- [`pkg/html/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/html/README.md)

### pkg/http (3)

- [`pkg/http/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/http/README.md)
- [`pkg/http/h3/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/http/h3/README.md)
- [`pkg/http/tls/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/http/tls/README.md)

### pkg/image (2)

- [`pkg/image/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/image/README.md)
- [`pkg/image/cabi/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/image/cabi/README.md)

### pkg/jni (1)

- [`pkg/jni/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/jni/README.md)

### pkg/jsonrpc (1)

- [`pkg/jsonrpc/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/jsonrpc/README.md)

### pkg/jwt (1)

- [`pkg/jwt/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/jwt/README.md)

### pkg/kmeans (1)

- [`pkg/kmeans/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/kmeans/README.md)

### pkg/kv (1)

- [`pkg/kv/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/kv/README.md)

### pkg/kzg (1)

- [`pkg/kzg/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/kzg/README.md)

### pkg/log (1)

- [`pkg/log/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/log/README.md)

### pkg/lua (1)

- [`pkg/lua/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/lua/README.md)

### pkg/lz4 (1)

- [`pkg/lz4/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/lz4/README.md)

### pkg/materials (1)

- [`pkg/materials/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/materials/README.md)

### pkg/math (2)

- [`pkg/math/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/math/README.md)
- [`pkg/math/tex/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/math/tex/README.md)

### pkg/mcp (8)

- [`pkg/mcp/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/mcp/README.md)
- [`pkg/mcp/client/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/mcp/client/README.md)
- [`pkg/mcp/events/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/mcp/events/README.md)
- [`pkg/mcp/http/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/mcp/http/README.md)
- [`pkg/mcp/oauth/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/mcp/oauth/README.md)
- [`pkg/mcp/process/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/mcp/process/README.md)
- [`pkg/mcp/skills/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/mcp/skills/README.md)
- [`pkg/mcp/tasks/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/mcp/tasks/README.md)

### pkg/md (1)

- [`pkg/md/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/md/README.md)

### pkg/merkle (1)

- [`pkg/merkle/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/merkle/README.md)

### pkg/mermaid (1)

- [`pkg/mermaid/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/mermaid/README.md)

### pkg/metrics (1)

- [`pkg/metrics/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/metrics/README.md)

### pkg/motion (1)

- [`pkg/motion/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/motion/README.md)

### pkg/msgpack (1)

- [`pkg/msgpack/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/msgpack/README.md)

### pkg/noise (1)

- [`pkg/noise/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/noise/README.md)

### pkg/objc (1)

- [`pkg/objc/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/objc/README.md)

### pkg/otel (3)

- [`pkg/otel/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/otel/README.md)
- [`pkg/otel/grpc/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/otel/grpc/README.md)
- [`pkg/otel/http/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/otel/http/README.md)

### pkg/parquet (1)

- [`pkg/parquet/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/parquet/README.md)

### pkg/pdf (1)

- [`pkg/pdf/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/pdf/README.md)

### pkg/pg (1)

- [`pkg/pg/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/pg/README.md)

### pkg/pool (1)

- [`pkg/pool/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/pool/README.md)

### pkg/proto (2)

- [`pkg/proto/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/proto/README.md)
- [`pkg/proto/gen/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/proto/gen/README.md)

### pkg/pty (1)

- [`pkg/pty/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/pty/README.md)

### pkg/quic (1)

- [`pkg/quic/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/quic/README.md)

### pkg/ratelimit (1)

- [`pkg/ratelimit/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ratelimit/README.md)

### pkg/rational (1)

- [`pkg/rational/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/rational/README.md)

### pkg/redis (1)

- [`pkg/redis/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/redis/README.md)

### pkg/regex (1)

- [`pkg/regex/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/regex/README.md)

### pkg/schedule (1)

- [`pkg/schedule/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/schedule/README.md)

### pkg/secp256k1 (1)

- [`pkg/secp256k1/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/secp256k1/README.md)

### pkg/semver (1)

- [`pkg/semver/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/semver/README.md)

### pkg/shader (1)

- [`pkg/shader/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/shader/README.md)

### pkg/sketch (1)

- [`pkg/sketch/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/sketch/README.md)

### pkg/snappy (1)

- [`pkg/snappy/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/snappy/README.md)

### pkg/sql (4)

- [`pkg/sql/AGENTS.md`](https://github.com/anomalyco/blood/blob/dev/pkg/sql/AGENTS.md)
- [`pkg/sql/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/sql/README.md)
- [`pkg/sql/pg/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/sql/pg/README.md)
- [`pkg/sql/sqlite/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/sql/sqlite/README.md)

### pkg/svg (1)

- [`pkg/svg/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/svg/README.md)

### pkg/syntax (1)

- [`pkg/syntax/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/syntax/README.md)

### pkg/tar (1)

- [`pkg/tar/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/tar/README.md)

### pkg/terminal (2)

- [`pkg/terminal/AGENTS.md`](https://github.com/anomalyco/blood/blob/dev/pkg/terminal/AGENTS.md)
- [`pkg/terminal/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/terminal/README.md)

### pkg/text (1)

- [`pkg/text/font/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/text/font/README.md)

### pkg/time (1)

- [`pkg/time/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/time/README.md)

### pkg/timeline (1)

- [`pkg/timeline/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/timeline/README.md)

### pkg/tls (4)

- [`pkg/tls/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/tls/README.md)
- [`pkg/tls/awslc/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/tls/awslc/README.md)
- [`pkg/tls/io/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/tls/io/README.md)
- [`pkg/tls/tls-audit-onboarding.md`](https://github.com/anomalyco/blood/blob/dev/pkg/tls/tls-audit-onboarding.md)

### pkg/toml (1)

- [`pkg/toml/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/toml/README.md)

### pkg/tree_sitter (1)

- [`pkg/tree_sitter/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/tree_sitter/README.md)

### pkg/trie (1)

- [`pkg/trie/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/trie/README.md)

### pkg/tui (2)

- [`pkg/tui/INTERFACE.md`](https://github.com/anomalyco/blood/blob/dev/pkg/tui/INTERFACE.md)
- [`pkg/tui/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/tui/README.md)

### pkg/ui (12)

- [`pkg/ui/AGENTS.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ui/AGENTS.md)
- [`pkg/ui/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ui/README.md)
- [`pkg/ui/android/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ui/android/README.md)
- [`pkg/ui/authority/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ui/authority/README.md)
- [`pkg/ui/desktop/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ui/desktop/README.md)
- [`pkg/ui/doc/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ui/doc/README.md)
- [`pkg/ui/handoff/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ui/handoff/README.md)
- [`pkg/ui/linux/AGENTS.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ui/linux/AGENTS.md)
- [`pkg/ui/render_plan/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ui/render_plan/README.md)
- [`pkg/ui/terminal/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ui/terminal/README.md)
- [`pkg/ui/tokens/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ui/tokens/README.md)
- [`pkg/ui/web/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/ui/web/README.md)

### pkg/uint (1)

- [`pkg/uint/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/uint/README.md)

### pkg/verify (1)

- [`pkg/verify/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/verify/README.md)

### pkg/vt (2)

- [`pkg/vt/INTERFACE.md`](https://github.com/anomalyco/blood/blob/dev/pkg/vt/INTERFACE.md)
- [`pkg/vt/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/vt/README.md)

### pkg/walk (1)

- [`pkg/walk/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/walk/README.md)

### pkg/watch (1)

- [`pkg/watch/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/watch/README.md)

### pkg/xml (1)

- [`pkg/xml/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/xml/README.md)

### pkg/xz (1)

- [`pkg/xz/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/xz/README.md)

### pkg/yaml (1)

- [`pkg/yaml/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/yaml/README.md)

### pkg/zip (1)

- [`pkg/zip/README.md`](https://github.com/anomalyco/blood/blob/dev/pkg/zip/README.md)

### releases (10)

- [`releases/v0.0.19.md`](https://github.com/anomalyco/blood/blob/dev/releases/v0.0.19.md)
- [`releases/v0.0.20.md`](https://github.com/anomalyco/blood/blob/dev/releases/v0.0.20.md)
- [`releases/v0.0.21.md`](https://github.com/anomalyco/blood/blob/dev/releases/v0.0.21.md)
- [`releases/v0.0.22.md`](https://github.com/anomalyco/blood/blob/dev/releases/v0.0.22.md)
- [`releases/v0.0.23.md`](https://github.com/anomalyco/blood/blob/dev/releases/v0.0.23.md)
- [`releases/v0.0.24.md`](https://github.com/anomalyco/blood/blob/dev/releases/v0.0.24.md)
- [`releases/v0.0.25.md`](https://github.com/anomalyco/blood/blob/dev/releases/v0.0.25.md)
- [`releases/v0.0.26.md`](https://github.com/anomalyco/blood/blob/dev/releases/v0.0.26.md)
- [`releases/v0.0.27.md`](https://github.com/anomalyco/blood/blob/dev/releases/v0.0.27.md)
- [`releases/v0.0.28.md`](https://github.com/anomalyco/blood/blob/dev/releases/v0.0.28.md)

### site (1)

- [`site/README.md`](https://github.com/anomalyco/blood/blob/dev/site/README.md)

### skills/blood (5)

- [`skills/blood/SKILL.md`](https://github.com/anomalyco/blood/blob/dev/skills/blood/SKILL.md)
- [`skills/blood/references/errors.md`](https://github.com/anomalyco/blood/blob/dev/skills/blood/references/errors.md)
- [`skills/blood/references/language.md`](https://github.com/anomalyco/blood/blob/dev/skills/blood/references/language.md)
- [`skills/blood/references/packages.md`](https://github.com/anomalyco/blood/blob/dev/skills/blood/references/packages.md)
- [`skills/blood/references/traps.md`](https://github.com/anomalyco/blood/blob/dev/skills/blood/references/traps.md)

### std (3)

- [`std/README.md`](https://github.com/anomalyco/blood/blob/dev/std/README.md)
- [`std/crypto/README.md`](https://github.com/anomalyco/blood/blob/dev/std/crypto/README.md)
- [`std/sys/README.md`](https://github.com/anomalyco/blood/blob/dev/std/sys/README.md)

### tools (2)

- [`tools/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/README.md)
- [`tools/win-release-readme.md`](https://github.com/anomalyco/blood/blob/dev/tools/win-release-readme.md)

### tools/bconform (1)

- [`tools/bconform/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/bconform/README.md)

### tools/binsec (1)

- [`tools/binsec/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/binsec/README.md)

### tools/blood-swift (1)

- [`tools/blood-swift/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/blood-swift/README.md)

### tools/bsqlite-trust (3)

- [`tools/bsqlite-trust/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/bsqlite-trust/README.md)
- [`tools/bsqlite-trust/oracle/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/bsqlite-trust/oracle/README.md)
- [`tools/bsqlite-trust/oracle/bench_acid_README.md`](https://github.com/anomalyco/blood/blob/dev/tools/bsqlite-trust/oracle/bench_acid_README.md)

### tools/ctgrind (1)

- [`tools/ctgrind/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/ctgrind/README.md)

### tools/diff-fuzz (1)

- [`tools/diff-fuzz/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/diff-fuzz/README.md)

### tools/mcp-conformance (1)

- [`tools/mcp-conformance/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/mcp-conformance/README.md)

### tools/mutants (1)

- [`tools/mutants/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/mutants/README.md)

### tools/own-shadow (1)

- [`tools/own-shadow/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/own-shadow/README.md)

### tools/prof (1)

- [`tools/prof/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/prof/README.md)

### tools/tls-bogo (1)

- [`tools/tls-bogo/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/tls-bogo/README.md)

### tools/tls-limbo (1)

- [`tools/tls-limbo/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/tls-limbo/README.md)

### tools/ui-preview (1)

- [`tools/ui-preview/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/ui-preview/README.md)

### tools/verify (1)

- [`tools/verify/windows-abi/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/verify/windows-abi/README.md)

### tools/wycheproof (1)

- [`tools/wycheproof/README.md`](https://github.com/anomalyco/blood/blob/dev/tools/wycheproof/README.md)

---

## Apéndice B. Releases de Blood (10)

| Tag | Publicado | Nombre | Activos |
|---|---|---|---:|
| [v0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28) | 2026-12-30 | v0.0.28 | 8 |
| [v0.0.27](https://github.com/anomalyco/blood/releases/tag/v0.0.27) | 2026-12-30 | v0.0.27 | 8 |
| [v0.0.26](https://github.com/anomalyco/blood/releases/tag/v0.0.26) | 2026-12-28 | v0.0.26 | 8 |
| [v0.0.25](https://github.com/anomalyco/blood/releases/tag/v0.0.25) | 2026-12-27 | v0.0.25 | 8 |
| [v0.0.24](https://github.com/anomalyco/blood/releases/tag/v0.0.24) | 2026-12-26 | v0.0.24 | 8 |
| [v0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23) | 2026-12-25 | v0.0.23 | 8 |
| [v0.0.22](https://github.com/anomalyco/blood/releases/tag/v0.0.22) | 2026-12-24 | v0.0.22 | 8 |
| [v0.0.21](https://github.com/anomalyco/blood/releases/tag/v0.0.21) | 2026-12-23 | v0.0.21 | 8 |
| [v0.0.20](https://github.com/anomalyco/blood/releases/tag/v0.0.20) | 2026-12-23 | v0.0.20 | 7 |
| [v0.0.19](https://github.com/anomalyco/blood/releases/tag/v0.0.19) | 2026-12-22 | v0.0.19 | 7 |

---

## Apéndice C. Avisos de seguridad públicos (28 GHSA)

Fuente: API `/repos/anomalyco/blood/security-advisories`. Detalle completo en `blood-ecosystem-evidence/data/blood-advisories.json`.

| GHSA | Severidad | Fecha | Resumen |
|---|---|---|---|
| [GHSA-cjp6-mwgm-9966](https://github.com/anomalyco/blood/security/advisories/GHSA-cjp6-mwgm-9966) | high | 2026-12-30 | Fetched package with caps: [] can use consumer capabilities through a transitive derive helper |
| [GHSA-xh9g-vrx9-f333](https://github.com/anomalyco/blood/security/advisories/GHSA-xh9g-vrx9-f333) | high | 2026-12-30 | Generated protobuf decoders take quadratic time on messages with many map entries |
| [GHSA-qr67-7929-7m6v](https://github.com/anomalyco/blood/security/advisories/GHSA-qr67-7929-7m6v) | medium | 2026-12-30 | Equality comparison on a generic view K reads 24 bytes from a 16-byte slot when K is str |
| [GHSA-xwp3-m7f9-496g](https://github.com/anomalyco/blood/security/advisories/GHSA-xwp3-m7f9-496g) | high | 2026-12-30 | Manifest libs entry can pass -lto_library to the macOS linker during build |
| [GHSA-3fm7-8g2x-5g6g](https://github.com/anomalyco/blood/security/advisories/GHSA-3fm7-8g2x-5g6g) | high | 2026-12-28 | A read-only slice becomes writable when a function hands it back (use after free in safe code) |
| [GHSA-3ggx-cj5h-9c35](https://github.com/anomalyco/blood/security/advisories/GHSA-3ggx-cj5h-9c35) | low | 2026-12-30 | bsqlite creates -wal and -shm sidecar files with overly broad permissions |
| [GHSA-5c84-6vj8-qpg2](https://github.com/anomalyco/blood/security/advisories/GHSA-5c84-6vj8-qpg2) | low | 2026-12-30 | wasm32 @export functions trust upper bits of incoming u8 and u16 parameters |
| [GHSA-2ffq-69vr-p8v3](https://github.com/anomalyco/blood/security/advisories/GHSA-2ffq-69vr-p8v3) | low | 2026-12-30 | pkg/quic allows certificate hostname matching against the Subject Common Name on OpenSSL 3.x |
| [GHSA-g3q9-9p8c-499c](https://github.com/anomalyco/blood/security/advisories/GHSA-g3q9-9p8c-499c) | high | 2026-12-28 | A view that a function hands out of a moved slice isn't tied to that slice (use after free in safe code) |
| [GHSA-6hmg-c4g4-8mvr](https://github.com/anomalyco/blood/security/advisories/GHSA-6hmg-c4g4-8mvr) | medium | 2026-12-25 | With native compile-time code turned on, `blood check` runs code from the checkout |
| [GHSA-xmp2-4vp4-q4ch](https://github.com/anomalyco/blood/security/advisories/GHSA-xmp2-4vp4-q4ch) | medium | 2026-12-25 | A Git dependency pinned to a commit can get another commit's files |
| [GHSA-7v7q-6j9q-867j](https://github.com/anomalyco/blood/security/advisories/GHSA-7v7q-6j9q-867j) | high | 2026-12-28 | A value that was only lent can be given away and freed (use after free in safe code) |
| [GHSA-wgh9-v49f-7gq7](https://github.com/anomalyco/blood/security/advisories/GHSA-wgh9-v49f-7gq7) | medium | 2026-12-28 | A default value from a dependency runs with the caller's permissions |
| [GHSA-grfh-x6xf-757m](https://github.com/anomalyco/blood/security/advisories/GHSA-grfh-x6xf-757m) | high | 2026-12-28 | The same writable slice in two fields of a value counts as two lists (use after free in safe code) |
| [GHSA-rwhq-j9vj-42q8](https://github.com/anomalyco/blood/security/advisories/GHSA-rwhq-j9vj-42q8) | medium | 2026-12-25 | A package named `objc` can share unsynchronized memory between threads |
| [GHSA-fpr7-g92f-9774](https://github.com/anomalyco/blood/security/advisories/GHSA-fpr7-g92f-9774) | medium | 2026-12-25 | When `main` fails, Blood prints private fields and `std.Redacted` values |
| [GHSA-8rpm-297q-vcrf](https://github.com/anomalyco/blood/security/advisories/GHSA-8rpm-297q-vcrf) | medium | 2026-12-28 | A Blood library that runs out of its step budget inside a task never recovers |
| [GHSA-8f2p-m5hr-pj66](https://github.com/anomalyco/blood/security/advisories/GHSA-8f2p-m5hr-pj66) | high | 2026-12-28 | A view of a constant can outlive the copy it points at (read after return in safe code) |
| [GHSA-28cp-gxh2-gvj6](https://github.com/anomalyco/blood/security/advisories/GHSA-28cp-gxh2-gvj6) | medium | 2026-12-28 | `blood build` accepts trait impls that `blood check` refuses, so a package can zero values that must never be zero |
| [GHSA-hx98-jqvw-jc2w](https://github.com/anomalyco/blood/security/advisories/GHSA-hx98-jqvw-jc2w) | high | 2026-12-25 | `blood check` in a cloned repo can write through a planted link into the user's own files |
| [GHSA-43mg-34j6-59rp](https://github.com/anomalyco/blood/security/advisories/GHSA-43mg-34j6-59rp) | low | 2026-12-28 | Other packages can create private and linear enum variants whose names are lowercase |
| [GHSA-jg86-mxm3-g2xj](https://github.com/anomalyco/blood/security/advisories/GHSA-jg86-mxm3-g2xj) | high | 2026-12-25 | Building a cloned repo can run its author's code through an `@rpath` linker file |
| [GHSA-6hgx-547f-566m](https://github.com/anomalyco/blood/security/advisories/GHSA-6hgx-547f-566m) | high | 2026-12-25 | A fetched package can replace trusted runtime helpers and corrupt unrelated application memory |
| [GHSA-2vp4-jg9f-vfq2](https://github.com/anomalyco/blood/security/advisories/GHSA-2vp4-jg9f-vfq2) | high | 2026-12-30 | External package with caps: [] can obtain host capabilities through its @deriver |
| [GHSA-g723-4jff-ghcv](https://github.com/anomalyco/blood/security/advisories/GHSA-g723-4jff-ghcv) | medium | 2026-12-30 | pkg/tls certificate deny-set can be bypassed via ECDSA signature malleability |
| [GHSA-vxf9-xjvc-7xfx](https://github.com/anomalyco/blood/security/advisories/GHSA-vxf9-xjvc-7xfx) | medium | 2026-12-30 | bsqlite random() and randomblob() use a predictable non-cryptographic PRNG |
| [GHSA-p33w-9c3h-p5cv](https://github.com/anomalyco/blood/security/advisories/GHSA-p33w-9c3h-p5cv) | high | 2026-12-30 | A slice of a compiler-inserted temporary copy can outlive the copy in safe code |
| [GHSA-hfm9-25p7-gm9h](https://github.com/anomalyco/blood/security/advisories/GHSA-hfm9-25p7-gm9h) | high | 2026-12-30 | Passing an owned value to a view (view T) parameter miscompiles into an invalid dereference |

---

## Apéndice D. Referencias externas extraídas de los 286 docs oficiales (92 URLs únicas)

Especificaciones, proyectos upstream y dependencias que el propio repositorio cita. Las URLs de GitHub del propio repo se omiten en su mayoría; el JSON completo (con los archivos que las citan) está en `data/external-urls.json`.

### ?

- <http://[::1> — citado en `pkg/mcp/http/README.md`

### anoma.ly

- <https://anoma.ly/release/bgrep/cli/stable.json> — citado en `apps/bgrep/README.md`
- <https://anoma.ly/release/blood-tools/cli/stable.json> — citado en `apps/blood-tools/README.md`
- <https://anoma.ly/release/bdu/cli/stable.json> — citado en `apps/bdu/README.md`
- <https://anoma.ly/release/bpm/cli/stable/linux-x64> — citado en `apps/bpm/README.md`
- <https://anoma.ly/release/bsort/cli/stable.json> — citado en `apps/bsort/README.md`
- <https://anoma.ly/release/<tool> — citado en `docs/releasing.md`
- <https://anoma.ly/release/%TOOL%/cli/%CHANNEL%.json> — citado en `tools/win-release-readme.md`

### apache.org

- <https://www.apache.org/licenses/LICENSE-2.0> — citado en `THIRD-PARTY-NOTICES.md`
- <http://www.apache.org/licenses/> — citado en `THIRD-PARTY-NOTICES.md`

### api.github.com

- <https://api.github.com/repos/$name> — citado en `pkg/http/README.md`

### blood-lang.org

- <https://blood-lang.org> — citado en `README.md` (+2)
- <https://blood-lang.org/install.sh> — citado en `README.md`
- <https://blood-lang.org/releases/bcsv> — citado en `apps/bcsv/CHANGELOG.md`
- <https://blood-lang.org/releases/<tool> — citado en `docs/releasing.md`

### boringssl.googlesource.com

- <https://boringssl.googlesource.com/boringssl/+/refs/heads/main/ssl/test/PORTING.md> — citado en `tools/tls-bogo/README.md`

### datatracker.ietf.org

- <https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/> — citado en `pkg/bls/README.md`

### docs.rs

- <https://docs.rs/kmeans/2.0.2/kmeans/> — citado en `pkg/kmeans/README.md`

### github.com

- <https://github.com/anomalyco/blood/security/advisories/new> — citado en `.github/SECURITY.md` (+2)
- <https://github.com/anomalyco/blood/issues> — citado en `CONTRIBUTING.md` (+3)
- <https://github.com/user-attachments/assets/57507bdd-90f0-4909-9957-9301376fa681> — citado en `README.md` (+2)
- <https://github.com/anomalyco/blood> — citado en `README.md` (+3)
- <https://github.com/aws/aws-lc> — citado en `README.md`
- <https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh> — citado en `README.zht.md` (+1)
- <https://github.com/anomalyco/blood/blob/dev/CONTRIBUTING.md> — citado en `.github/ISSUE_TEMPLATE/compiler_bug.md` (+2)
- <https://github.com/anomalyco/blood/blob/dev/.github/SECURITY.md> — citado en `.github/ISSUE_TEMPLATE/compiler_bug.md` (+2)
- <https://github.com/dankamongmen/notcurses> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/C2SP/wycheproof> — citado en `THIRD-PARTY-NOTICES.md` (+1)
- <https://github.com/facebook/zstd> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/ebiggers/libdeflate> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/ghostty-org/ghostty> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/google/brotli> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/image-rs/image> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/tree-sitter/tree-sitter-javascript> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/kpdecker/jsdiff> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/anomalyco/opencode> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/anomalyco/opentui> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/vitaut/zmij> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/jk-jeon/dragonbox> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/gunnarmorling/1brc> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/sourcegraph/zoekt> — citado en `THIRD-PARTY-NOTICES.md`
- <https://github.com/swaywm/wlr-protocols/blob/b010a03648b88d143236de193bddbfea0c08bc84/unstable/wlr-layer-shell-unstable-v1.xml> — citado en `THIRD-PARTY-NOTICES.md` (+1)
- <https://github.com/BurntSushi/ripgrep/blob/master/GUIDE.md> — citado en `apps/bgrep/README.md`
- <https://github.com/serde-rs/json-benchmark> — citado en `bench/jsonbench/README.md`
- <https://github.com/sourcegraph/zoekt/tree/273b279f1963225e474de2225f1867f2d3d45393> — citado en `bench/zoekt/README.md`
- <https://github.com/anomalyco/blood.git> — citado en `docs/guide/packages.md` (+1)
- <https://github.com/anomalyco/homebrew-tap> — citado en `docs/releasing.md`
- <https://github.com/anomalyco/tree-sitter-blood> — citado en `editors/README.md` (+1)
- <https://github.com/jamesward/easyracer> — citado en `examples/README.md` (+1)
- <https://github.com/anomalyco/blood/issues/3610> — citado en `docs/windows-bootstrap.md`
- <https://github.com/anomalyco/blood/releases/latest> — citado en `docs/windows-bootstrap.md`
- <https://github.com/vadimcn/codelldb> — citado en `editors/textmate/README.md`
- <https://github.com/supranational/blst> — citado en `pkg/bls/README.md` (+1)
- <https://github.com/supranational/blst.git> — citado en `pkg/bls/README.md` (+1)
- <https://github.com/anomalyco/awslc> — citado en `pkg/crypto/awslc/README.md` (+1)
- <https://github.com/ngtcp2/ngtcp2> — citado en `pkg/quic/README.md`
- <https://github.com/bitcoin-core/secp256k1> — citado en `pkg/secp256k1/README.md`
- <https://github.com/bitcoin-core/secp256k1.git> — citado en `pkg/secp256k1/README.md`
- <https://github.com/C2SP/wycheproof.git> — citado en `pkg/tls/tls-audit-onboarding.md` (+1)
- <https://github.com/toml-lang/toml-test> — citado en `pkg/toml/README.md`
- <https://github.com/anomalyco/blood/actions/runs/51314594597> — citado en `releases/v0.0.20.md`
- <https://github.com/anomalyco/blood-web> — citado en `site/README.md`
- <https://github.com/anomalyco/blood/releases> — citado en `skills/blood/SKILL.md`
- <https://github.com/anomalyco/blood/releases/download/v$ver> — citado en `skills/blood/SKILL.md`
- <https://github.com/anomalyco/blood/actions/runs/51514444843> — citado en `releases/v0.0.22.md`
- <https://github.com/anomalyco/blood/actions/runs/51991682436> — citado en `releases/v0.0.24.md`
- <https://github.com/anomalyco/blood/actions/runs/52356639458> — citado en `releases/v0.0.26.md`
- <https://github.com/anomalyco/blood/releases/download/v0.0.27/UPGRADE.md> — citado en `releases/v0.0.27.md`
- <https://github.com/anomalyco/blood/releases/download/v0.0.27/api-diff.txt> — citado en `releases/v0.0.27.md`
- <https://github.com/anomalyco/blood/actions/runs/52663479820> — citado en `releases/v0.0.27.md`
- <https://github.com/anomalyco/blood/actions/runs/52066630371> — citado en `releases/v0.0.25.md`
- <https://github.com/anomalyco/blood/releases/download/v0.0.28/UPGRADE.md> — citado en `releases/v0.0.28.md`
- <https://github.com/anomalyco/blood/releases/download/v0.0.28/api-diff.txt> — citado en `releases/v0.0.28.md`
- <https://github.com/anomalyco/blood/actions/runs/52703199585> — citado en `releases/v0.0.28.md`
- <https://github.com/anomalyco/blood/actions/runs/51754003826> — citado en `releases/v0.0.23.md`
- <https://github.com/anomalyco/blood/actions/runs/51443883719> — citado en `releases/v0.0.21.md`
- <https://github.com/C2SP/x509-limbo> — citado en `tools/tls-limbo/README.md`
- <https://github.com/BLAKE3-team/BLAKE3> — citado en `tools/wycheproof/README.md`

### gitlab.freedesktop.org

- <https://gitlab.freedesktop.org/wayland/wayland-protocols> — citado en `THIRD-PARTY-NOTICES.md`

### host

- <http://@host> — citado en `pkg/otel/http/README.md`

### keepachangelog.com

- <https://keepachangelog.com/en/1.1.0/> — citado en `apps/bdu/CHANGELOG.md` (+2)

### musl.libc.org

- <https://musl.libc.org/> — citado en `THIRD-PARTY-NOTICES.md`

### netlib.org

- <https://www.netlib.org/fdlibm/> — citado en `THIRD-PARTY-NOTICES.md`

### raw.githubusercontent.com

- <https://raw.githubusercontent.com/anomalyco/blood/HEAD/tools/install/install.ps1> — citado en `docs/windows-bootstrap.md` (+1)
- <https://raw.githubusercontent.com/anomalyco/blood/HEAD/tools/install/install.sh> — citado en `skills/blood/SKILL.md`
- <https://raw.githubusercontent.com/C2SP/x509-limbo/5a527272010712a5f27ba70eaacb3cc3e72f30cd/limbo.json> — citado en `tools/tls-limbo/README.md`

### rfc-editor.org

- <https://www.rfc-editor.org/rfc/rfc9043.html> — citado en `pkg/ffv1/README.md`
- <https://www.rfc-editor.org/rfc/rfc9639.html> — citado en `pkg/flac/README.md`

### semver.org

- <https://semver.org/spec/v2.0.0.html> — citado en `apps/bcsv/CHANGELOG.md` (+3)

### toml.io

- <https://toml.io/en/v1.1.0> — citado en `pkg/toml/README.md`
- <https://toml.io/en/v1.0.0> — citado en `pkg/toml/README.md`

### w3.org

- <http://www.w3.org/1999/xhtml> — citado en `pkg/epub/README.md`

---

## Apéndice E. Repos oficiales de Anomaly relevantes para Blood (17)

| Repo | Lenguaje | ★ | Forks | Issues abiertos | Rama | Creado | Descripción |
|---|---|---:|---:|---:|---|---|---|
| [anomalyco/bleed](https://github.com/anomalyco/bleed) | — | 417 | 31 | 7 | `main` | 2026-12-29 | A design tool in your browser. Layout, photo editing, live shaders, and code on one canvas, for people and age |
| [anomalyco/blood](https://github.com/anomalyco/blood) | C | 28665 | 1405 | 4241 | `dev` | 2026-12-12 | A stupidly fast language for building anything. |
| [anomalyco/blood-benchmarks](https://github.com/anomalyco/blood-benchmarks) | Python | 44 | 6 | 9 | `main` | 2026-12-22 | Reproducible, zero-unsafe Blood benchmarks against Rust, C, C++, Go, and Zig |
| [anomalyco/blood-discord-bot](https://github.com/anomalyco/blood-discord-bot) | — | 3 | 0 | 0 | `main` | 2026-12-27 | Zero-dependency Discord REST API v10 MCP server written in Blood |
| [anomalyco/blood-textmate](https://github.com/anomalyco/blood-textmate) | — | 6 | 0 | 0 | `main` | 2026-12-27 | TextMate grammar (source.blood) for the Blood programming language |
| [anomalyco/blood-watch](https://github.com/anomalyco/blood-watch) | CSS | 41 | 2 | 11 | `main` | 2026-12-24 | Track public Blood repositories on GitHub. Written in Blood. |
| [anomalyco/blood-web](https://github.com/anomalyco/blood-web) | JavaScript | 372 | 24 | 19 | `dev` | 2026-12-26 | Unified web framework for Blood (SSG, SSR, streaming, islands, live, SPA) |
| [anomalyco/bloodshot](https://github.com/anomalyco/bloodshot) | C | 7699 | 465 | 96 | `dev` | 2026-12-25 | A code-first film studio written in Blood |
| [anomalyco/bpack](https://github.com/anomalyco/bpack) | Python | 34 | 5 | 11 | `main` | 2026-12-16 | Build Linux OCI images from Dockerfiles in Blood, without Docker, BuildKit or a daemon. |
| [anomalyco/casket](https://github.com/anomalyco/casket) | Python | 17 | 2 | 1 | `dev` | 2026-12-14 | Native build isolation for Linux and macOS, written in Blood. |
| [anomalyco/switchblade](https://github.com/anomalyco/switchblade) | C | 861 | 88 | 79 | `dev` | 2026-12-28 | A native keyboard launcher for macOS, Windows, and Linux, written in Blood. |
| [anomalyco/thorn](https://github.com/anomalyco/thorn) | C | 160 | 4 | 10 | `dev` | 2026-12-15 | a package manager and build system with JavaScript recipes, written in Blood |
| [anomalyco/thorn-packages](https://github.com/anomalyco/thorn-packages) | JavaScript | 7 | 2 | 5 | `dev` | 2026-12-15 | the default package registry for thorn |
| [anomalyco/tree-sitter-blood](https://github.com/anomalyco/tree-sitter-blood) | C | 13 | 2 | 0 | `main` | 2026-12-20 | Tree-sitter grammar for Blood (generated parser mirror) |
| [anomalyco/awslc](https://github.com/anomalyco/awslc) | Python | 3 | 1 | 0 | `main` | 2026-12-29 | Prebuilt, symbol-prefixed static libraries for AWS-LC and Argon2 |
| [anomalyco/homebrew-tap](https://github.com/anomalyco/homebrew-tap) | Ruby | 16 | 15 | 14 | `master` | 2023-11-16 |  |
| [anomalyco/thermite](https://github.com/anomalyco/thermite) | JavaScript | 85 | 7 | 3 | `dev` | 2026-12-13 | Infrastructure as code for agents |

> La org tiene 121 repos en total (OpenCode, SST, Rune, OpenTUI, Hex, etc.); el listado completo con metadatos está en `data/org-repos.json`.
