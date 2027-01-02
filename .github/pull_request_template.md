## Resumen

<!-- Qué cambia y por qué. Mantén el foco en el alcance del issue. -->

## Issue relacionado

Closes #

## Cambios

<!-- Lista de cambios por repo: principal y, si aplica, docs/public y docs/internal. -->

-

## Documentación

<!-- Marca lo que aplique y actualiza FILE-MANIFEST.md del repo de docs correspondiente. -->

- [ ] No requiere cambios de documentación.
- [ ] Docs actualizadas en `docs/public` (rama `issue-*` propia + `FILE-MANIFEST.md`).
- [ ] Docs actualizadas en `docs/internal` (rama `issue-*` propia + `FILE-MANIFEST.md`).
- [ ] `node scripts/audit-docs.mjs --require-internal --json` verde.
- [ ] `CHANGELOG.md` actualizado en `[Unreleased]` si el cambio es visible.

## Pruebas

<!-- Comandos ejecutados y salida real resumida; no inventar salidas. -->

- [ ] `node --test tests/*.test.mjs`
- [ ] `node tools/cli.mjs validate`
- [ ] `node tools/cli.mjs eval`
- [ ] `node tools/cli.mjs index --check`
- [ ] `node tools/smoke-mcp.mjs`
- [ ] `git diff --check`

```text
pega aquí la salida real o el resumen de comandos
```

## Riesgos y limitaciones

<!-- Riesgos, residuales no bloqueantes, lo no probado, impacto de seguridad o compatibilidad. -->

## Checklist

- [ ] El título sigue Conventional Commits y el cambio respeta el alcance del issue.
- [ ] Rama base correcta (`issue-*` → `develop`; docs → `main` del repo de docs; `main` solo desde `develop`/`staging`/`hotfix/*`).
- [ ] Sin dependencias npm nuevas ni cambios funcionales no relacionados.
- [ ] Sin secretos, credenciales ni detalles internos en docs públicos.
- [ ] Se conservan los avisos críticos (pre-alpha, cripto/TLS sin auditar, ownership checker, no PRs externos a `anomalyco/blood`).
- [ ] Versiones consistentes (`VERSION`, `package.json`, `.claude-plugin/plugin.json`, `knowledge/manifest.json`); no se bumpea la versión antes del release.
- [ ] Worktree limpio en repo principal y submódulos; commits en las ramas correctas.
