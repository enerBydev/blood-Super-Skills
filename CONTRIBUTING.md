# Contributing — Blood Super Skills

Gracias por contribuir. Este repositorio mantiene un pack de Agent Skills, un
bundle de conocimiento verificado y un CLI/MCP cero-dependencias para Blood.
Lee primero [README.md](README.md), [SECURITY.md](SECURITY.md) y
[docs/README.md](docs/README.md).

## Avisos obligatorios

- **Blood es pre-alpha** y rompe compatibilidad antes de 1.0.
- **Criptografía/TLS de Blood no está auditada**; no eleves garantías de seguridad.
- **El ownership checker tiene huecos conocidos**; no afirmes corrección total de ownership.
- **No abras PRs, issues ni contacto upstream en `anomalyco/blood`**; documenta los hallazgos en este repositorio.

## Reglas de arquitectura

- Sin dependencias npm (runtime, build o test): solo Node.js ≥20 stdlib y `node:test`.
- `shared/sources.json` es el único registro de fuentes; `knowledge/upstream/` es generado y no se edita a mano.
- Cada blob ingerido debe verificar su GitHub git blob SHA-1; no debilites esa comprobación.
- El índice BM25 es determinista: sin timestamps en secciones; reconstruye y commitea `knowledge/search-index.json` tras cambios de conocimiento (`node tools/cli.mjs index --check`).
- Las skills son capas finas de routing/procedimiento; el contenido canónico vive en `knowledge/`.
- El servidor MCP es local y de solo lectura; stdout solo lleva JSON-RPC y los logs van a stderr.
- La documentación está federada en submódulos: `docs/public` (público, HTTPS) y `docs/internal` (privado, SSH). Los cambios de docs se commitean primero en su repo de docs, actualizan su `FILE-MANIFEST.md` y luego se pinea el commit en este repo. Ver [docs/README.md](docs/README.md); la decisión está en `docs/public/adr/ADR-0005-docs-federation-submodules.md`.
- Conserva las advertencias críticas en docs, skills y adapters.
- Snapshot actual: Blood `v0.0.30` (525 archivos, 4,864,726 bytes, 16 fuentes, 12 releases y 44 advisories), índice 514 docs / 2636 secciones / 32,001 términos y 18 guías oficiales.

## Modelo de ramas y flujo

- Ramas `issue/*` desde `develop`; PR a `develop` con squash merge.
- `staging` es una rama temporal a demanda desde `develop` para release candidates; nunca recibe features.
- `main` solo recibe PRs de `develop`, `staging` o `hotfix/*`; el PR de release `staging → main` se mergea con merge commit (no squash) para que `main` conserve la historia de `develop`, y `develop` se alinea a `main` por fast-forward (back-merge solo si el fast-forward no es posible).
- Los PRs de docs van contra `main` de su repo de docs y se mergean antes de actualizar el gitlink en este repo. Los submódulos docs declaran `branch = main`; `docs/internal` declara `update = none` para que clones recursivos (incluido Dependabot) omitan el repo privado; el override explícito es `git -c submodule.docs/internal.update=checkout submodule update --init docs/internal`.
- El agregador `enerBydev/MySuperSkills` rastrea la rama `main` pinneado al commit de release (no `develop`); estado actual: commit `eb11cd5`, rama `main`, gitlink `3c4bcec`.
- Los agentes trabajan en un worktree por issue y en contexto separado de la evaluación; dev no hace push, merge, PR ni cambios de settings. Ver `docs/public/adr/ADR-0007-dev-eval-loop-worktree.md` y las reglas de operación.
- Commits con Conventional Commits (`feat`, `fix`, `docs`, `test`, `chore`, `ci`, `refactor`, `security`), referenciando el Issue cuando aplique.
- Un PR debe usar la plantilla [.github/pull_request_template.md](.github/pull_request_template.md), enlazar su issue (`Closes #N`/`Refs #N`) y pasar los checks.

## Flujo de trabajo

1. Abre o toma un issue con la plantilla [.github/ISSUE_TEMPLATE/issue.md](.github/ISSUE_TEMPLATE/issue.md) (Contexto, Alcance, Entregables, Aceptación, Evidencia).
2. Crea un worktree y rama `issue-<n>-<slug>` desde `origin/develop`:
   ```bash
   git worktree add ../blood-Super-Skills-worktrees/issue-<n>-<slug> -b issue-<n>-<slug> origin/develop
   cd ../blood-Super-Skills-worktrees/issue-<n>-<slug>
   git submodule update --init docs/public    # docs/internal se salta en clones recursivos (update = none); ver docs/README.md
   ```
3. Si tocas docs, crea la rama homónima en cada submódulo desde `main` y commitea allí primero.
4. Implementa cambios quirúrgicos solo del alcance del issue; no toques archivos de otros issues.
5. Ejecuta los checks locales y deja las ramas limpias; entrega handoff con comandos y salidas reales.
6. El orquestador mergea docs (si aplica), actualiza gitlinks y mergea el PR del issue a `develop`.

## Comandos de verificación

```bash
npm test                               # 402 tests con ambos submódulos (docs/public + override docs/internal)
npm run test:coverage                  # cobertura nativa Node >=22, umbrales 90/80/92 sobre 22 archivos instrumentados
node tools/cli.mjs validate            # bundle, skills, routing, guías, verify, índice
node tools/cli.mjs eval --check --holdout  # golden 118+75 + holdout 16 contra baselines
node tools/cli.mjs index --check       # frescura determinista del índice (2636 secciones)
node tools/cli.mjs verify              # 525/525 archivos, 16 fuentes, 4,864,726 bytes
node tools/cli.mjs scan --strict       # 526 archivos, 7 allowlisted SHA-pinned, 0 unresolved/stale
npm run audit:files                    # FILE-MANIFEST.md 126 filas / 126 archivos
node tools/smoke-mcp.mjs               # handshake MCP + pureza estricta
node scripts/audit-docs.mjs --require-internal --json   # docs públicos + internos
npm run docs:audit:public              # docs públicos solamente (CI sin acceso privado)
npm run package:smoke                  # npm pack real + CLI/MCP empaquetados
node scripts/check-version.mjs --tag v0.2.1 --json
git diff --check
```

Estado actual (0.2.1): todos los comandos anteriores existen y forman parte de
los gates de CI/release; `npm test` verde con y sin submódulos (skips explícitos).
No inventes umbrales ni salidas.

## Documentación y changelog

- Docs públicas (producto): `docs/public/` — requisitos, arquitectura, API, pruebas, observabilidad, harnesses, procedencia, release, guías, referencia, ADRs y `FILE-MANIFEST.md`.
- Docs internas (programa): `docs/internal/` — programa, roadmap, catálogo de issues, plan de archivos, gates, riesgos, operaciones, decisiones y evaluación.
- Actualiza `FILE-MANIFEST.md` del repo de docs correspondiente al añadir/renombrar archivos; el auditor falla si falta cobertura, hay enlaces rotos, marcadores pendientes en prosa o URLs incorrectas.
- No pongas secretos, credenciales ni detalles internos del programa en `docs/public`.
- Mantén `CHANGELOG.md` en formato Keep a Changelog con `[Unreleased]` no vacío; la sección de versión se añade al liberar (`## [0.2.1] - 2027-01-02` ya presente, con `## [0.2.0] - 2027-01-01` y `## [0.1.0] - 2026-12-30` como historial).
- Mantén consistentes `VERSION`, `package.json#version`, `.claude-plugin/plugin.json#version` y `knowledge/manifest.json#bundleVersion`. La versión actual es `0.2.1` (publicada en GitHub el 2027-01-02; tag `v0.2.1` sobre `3c4bcec`, run `53292697572`), con `## [0.2.1] - 2027-01-02` en `CHANGELOG.md` y `[Unreleased]` no vacío; cualquier bump futuro pasa por `node scripts/check-version.mjs --tag vX.Y.Z`.

## Añadir una fuente

1. Añade la entrada en `shared/sources.json` (`ingest: true` para repos de docs; resto solo procedencia).
2. Ejecuta `node tools/cli.mjs sync`.
3. Si es un dominio nuevo, ajusta skill, `shared/routing.json` y `evals/routing.json`.
4. Añade términos golden QA cuando la fuente responda preguntas recurrentes.
5. Ejecuta `npm test && node tools/cli.mjs validate && node tools/cli.mjs eval`.

## Licencia

Al contribuir aceptas que tu contribución se publique bajo la licencia MIT del
repositorio (ver `LICENSE`); el contenido upstream conserva su licencia y
atribución (ver `knowledge/PROVENANCE.md`).
