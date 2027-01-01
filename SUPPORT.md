# Support — Blood Super Skills

## Dónde preguntar

- **Bugs y peticiones reproducibles:** abre un issue en https://github.com/enerBydev/blood-Super-Skills/issues usando la plantilla [issue](.github/ISSUE_TEMPLATE/issue.md) (Contexto, Alcance, Entregables, Aceptación, Evidencia).
- **Vulnerabilidades:** sigue [SECURITY.md](SECURITY.md) y usa el canal privado; no abras un issue público.
- **Preguntas de uso:** revisa primero [README.md](README.md), [docs/README.md](docs/README.md) y la documentación pública en `docs/public/` (requisitos, arquitectura, API, harnesses, install offline, versionado y ADRs).

## Qué incluir en un reporte

1. Versión: salida de `node tools/cli.mjs status` (o `VERSION`) y harness (OpenCode, Claude Code, Codex, Cursor, genérico).
2. Entorno: `node --version`, sistema operativo.
3. Comando o tool MCP exactos, entradas y salida/error (redacta secretos y datos personales).
4. Si aplica: si inicializaste `docs/public` o `docs/internal`, y salida de `npm test`, `node tools/cli.mjs doctor --json`, `node tools/cli.mjs validate`, `node tools/cli.mjs eval --check --holdout`, `node tools/cli.mjs verify`, `node scripts/audit-docs.mjs --json`.
5. Comportamiento esperado y reproducción mínima.

## Qué no cubre este soporte

- El compilador Blood, su toolchain, su ownership checker o su criptografía/TLS: consulta las fuentes de `anomalyco/blood` (y no abras PRs/issues externos en su nombre desde este proyecto).
- Garantías de seguridad sobre Blood: es pre-alpha, cripto/TLS sin auditar y ownership checker con huecos conocidos.
- Publicación npm real ni credenciales de terceros.
- SLA o soporte comercial: el proyecto es comunitario y mantenido por `enerBydev`.

## Principios de la comunidad

- Sé respetuoso y concreto; comparte evidencia reproducible.
- No publiques secretos, tokens, rutas privadas ni detalles internos del programa en issues públicos.
- Respeta la licencia MIT del repositorio y las licencias de las fuentes upstream.
