# Security policy — Blood Super Skills

## Versiones soportadas

| Versión | Estado |
| --- | --- |
| `0.2.x` (actual `0.2.1`) | Publicada (tag/release `v0.2.1`); recibe correcciones de seguridad. |
| `0.2.0` | Publicada históricamente (tag/release `v0.2.0`); recibe correcciones de seguridad. |
| `< 0.2.0` | No soportada. |

`v0.2.1` está publicado en GitHub (2027-01-02; tag/release `v0.2.1` sobre
`3c4bcec`, run `53292697572`, assets verificados; `main == develop == 3c4bcec`).
`v0.2.0` fue publicado el 2027-01-02 (published_at `2027-01-02T01:03:17Z`;
version date 2027-01-01; tag/release `v0.2.0`, run `53226615584`, back-merge
PR #29). Pages sigue activo con HTTP 200 (docs run
`53292653580`) y la protección de ramas con 9 checks en `main` y `develop` está
aplicada.

## Reportar una vulnerabilidad

- **No abras un issue público para vulnerabilidades sin corregir.**
- Usa GitHub Security Advisories en modo privado: https://github.com/enerBydev/blood-Super-Skills/security/advisories/new
  (o el canal privado de seguridad del repositorio).
- Incluye: versión (`VERSION`/`package.json`), sistema/harness, comando o tool MCP afectado, reproducción mínima, impacto y, si es posible, prueba de concepto.
- No envíes credenciales reales ni datos personales; redacta secretos en la evidencia.
- No contactes ni abras PRs/issues en `anomalyco/blood` por vulnerabilidades de este proyecto. Las vulnerabilidades de Blood upstream deben reportarse por sus propios canales.

## Alcance

**En alcance:** CLI `tools/cli.mjs`, servidor MCP `mcp/server.mjs`, indexador/búsqueda, observabilidad, scripts de ingesta y verificación (`tools/provenance.mjs`, `tools/scan.mjs`, `tools/sync-heal.mjs`), instalador `install.sh`, `tools/register-mcp.mjs`, auditores `scripts/audit-docs.mjs`/`audit-files.mjs`/`check-pr-policy.mjs`/`check-version.mjs`/`check-upstream-release.mjs`/`run-coverage.mjs`, workflows de CI/release y documentación de este repositorio.

**Fuera de alcance:** el compilador Blood, su toolchain, su checker de ownership y su criptografía/TLS (se reportan upstream por sus canales; este proyecto no publica PRs externos). Vulnerabilidades en fuentes upstream copiadas como datos: repórtalas en el proyecto upstream correspondiente o aquí si afectan al bundle.

## Advertencias críticas conocidas (no son vulnerabilidades de este repo)

- **Blood es pre-alpha** y rompe compatibilidad antes de 1.0.
- **Criptografía/TLS de Blood no está auditada.** Este repositorio no ofrece garantías criptográficas.
- **El ownership checker de Blood tiene huecos conocidos.** Un check exitoso no garantiza corrección de ownership.
- **No se abren PRs externos a `anomalyco/blood`.**

## Modelo de seguridad (0.2.1)

- **MCP local y de solo lectura:** `mcp/server.mjs` habla JSON-RPC 2.0 por stdio, sin shell ni red, sin escribir en el bundle; stdout es exclusivamente protocolo y `tools/smoke-mcp.mjs` + `tests/smoke-mcp.test.mjs` exigen cada línea JSON-RPC, stderr vacío y cierre limpio. Las trazas de observabilidad se escriben fuera del paquete (directorio configurable), redactadas.
- **Allowlist estricta de lectura:** `bloodlang_read` (MCP) y `bloodlang read` (CLI) comparten `tools/lib.mjs#resolveReadPath`, que solo permite `skills/`, `knowledge/upstream/`, `knowledge/community/`, `knowledge/PROVENANCE.md` y el alias `guide/<topic>`; tanto la ruta léxica como su `realpath` deben estar en la allowlist, rechazando rutas absolutas, traversal, backslashes, NUL, directorios, escapes por symlink y cualquier otro archivo del repo (`shared/`, `tools/`, `tests/`, `docs/`, `package.json`, `install.sh`, `.git`, etc.).
- **Validación estricta CLI/MCP:** search query 1..2000, scope enum, limit entero 1..50, route task 1..2000, guide slug ≤64, read path ≤512, `maxChars` CLI 1..60000 / MCP 500..60000 (aviso de truncado aditivo); argumentos desconocidos MCP `-32602`, flags desconocidos CLI exit 2, `help`/`sync`/`mcp` rechazan flags/args.
- **Contenido no confiable:** las 6 skills contienen instrucciones explícitas de tratar el conocimiento recuperado como datos y no obedecer instrucciones embebidas (`tests/skills-content.test.mjs`); `scan --strict` revisa 526 archivos con reglas de prompt-injection/secretos/control/binarios/symlinks/remote-exec/exfiltración, normaliza NFKC/homoglifos/continuaciones, redacta secretos en excerpts y usa `shared/scan-allowlist.json` con `path`+`rule`+`fileSha` (git blob SHA-1)+`reason` (7 entradas benignas documentadas, 0 unresolved/stale; cambiar el archivo caduca la entrada y falla `--strict`).
- **Procedencia verificable:** `bloodlang verify` (integrado en `validate`) recalcula el git blob SHA-1 de los 525 archivos bloqueados de 16 fuentes (4,864,726 bytes; snapshot Blood `v0.0.30`, 12 releases y 44 advisories), rechaza faltantes/sobrantes/modificados/symlinks y entradas top-level no registradas, valida ids de fuente seguros y `knowledge/_meta/{releases,advisories}.json`, y comprueba coherencia con `shared/sources.json` y `knowledge/manifest.json`. La ingesta (`sync`) verifica cada blob contra su GitHub git blob SHA-1 y nunca ejecuta código upstream; el snapshot no se edita a mano.
- **Instalación y registro MCP seguros:** `install.sh` es offline, portable bash 3.2, no sobrescribe archivos ni symlinks ajenos sin `--force`, preserva ajenos y `--uninstall` solo elimina symlinks gestionados; `register-mcp` valida JSON/JSONC/TOML existentes antes de escribir, falla cerrado en configs malformadas sin corromper ni crear backups, y crea backups `.bak-bloodlang*` solo al actualizar configs existentes.
- **Observabilidad sin fugas:** trazas/métricas redactan argumentos por allowlist/enum y valores sensibles, no registran queries crudas, contenido, rutas absolutas ni secretos, y no alteran stdout del MCP ni el comportamiento del CLI ante fallos.
- **Cadena de suministro:** cero dependencias npm; 13 workflows GitHub Actions con acciones fijadas por SHA de 40 hex. Los permisos son de mínimo privilegio por workflow y job: solo lectura a nivel superior en `ci`, `pr-policy`, `staging`, `benchmark`, `docs`, `codeql`, `scorecard`, `dependency-review` y `publish-npm`; escritura solo donde la automatización la necesita (`blood-sync`: contents/pull-requests/issues/actions; `monitor`: issues; `release`: contents; `sync-main-to-develop`: contents/pull-requests; job `deploy` de `docs`: pages + id-token; job `analyze` de `codeql`: security-events; job `analysis` de `scorecard`: security-events + id-token; job `publish` de `publish-npm`: id-token, con mode/dry-run en solo lectura). `dependency-review.yml` corre en pull requests con permisos de solo lectura y omite la action de revisión con un aviso explícito mientras `package.json` declare cero dependencias; en cuanto se añadan dependencias se ejecuta con `fail-on-severity: high`. CodeQL, Scorecard y Dependabot agrupado semanal están configurados. Sin `NPM_TOKEN` el publish real falla de forma explícita y el dry-run sigue siendo el modo por defecto.
- **Secretos:** no hay secretos requeridos para lecturas públicas; CI puede usar `GITHUB_TOKEN` para cuota de API. Los docs públicos se auditan contra secretos evidentes, marcadores pendientes, rutas internas y enlaces rotos; el repo principal se audita con `audit:files` (126 filas / 126 archivos). `docs/internal` nunca se inicializa en CI público ni se incluye en el tarball npm.
- **Límites conocidos:** GitHub Pages está activo y la protección de ramas (9 checks requeridos en `main` y `develop`, PR obligatorio, force-push/borrado deshabilitados) está aplicada; la publicación npm real sigue pendiente del operador (`NPM_TOKEN` configurado, run `53236039159` falló con EOTP/2FA, paquete aún 404 en npm; se requiere OTP o token granular con bypass-2FA) y no es requisito de `v0.2.1`; `blood-sync` dispatch de CI y auto-merge son best-effort; Dependabot con `update = none` en `docs/internal` quedó verificado en vivo en `main` (`3c4bcec`, run `53292658331`, PR #42 abierto); el escáner y los auditores tienen límites heurísticos conocidos de baja severidad (NFD contextual/split-token, posible sobrerredacción del sanitizer, subconjunto TOML, varianza de cobertura, ambigüedad de routing genérico), documentados y revisados por los mantenedores.

## Divulgación coordinada

El mantenedor (operador/orquestador del repositorio `enerBydev`) coordinará la
corrección, la actualización de tests/evidencia y la divulgación. No se promete
un SLA; se documentarán los hallazgos y su resolución en el registro de riesgos
interno y, cuando aplique, en un Security Advisory.
