# Security policy — Blood Super Skills

## Versiones soportadas

| Versión | Estado |
| --- | --- |
| `0.1.x` (actual `0.1.0`) | Recibe correcciones de seguridad. |
| `< 0.1.0` | No soportada. |

El release objetivo `v0.2.0` aún no está publicado.

## Reportar una vulnerabilidad

- **No abras un issue público para vulnerabilidades sin corregir.**
- Usa GitHub Security Advisories en modo privado: https://github.com/enerBydev/blood-Super-Skills/security/advisories/new
  (o el canal privado de seguridad del repositorio).
- Incluye: versión (`VERSION`/`package.json`), sistema/harness, comando o tool MCP afectado, reproducción mínima, impacto y, si es posible, prueba de concepto.
- No envíes credenciales reales ni datos personales; redacta secretos en la evidencia.
- No contactes ni abras PRs/issues en `anomalyco/blood` por vulnerabilidades de este proyecto. Las vulnerabilidades de Blood upstream deben reportarse por sus propios canales.

## Alcance

**En alcance:** CLI `tools/cli.mjs`, servidor MCP `mcp/server.mjs`, indexador/búsqueda, scripts de ingesta y verificación, instalador `install.sh`, `tools/register-mcp.mjs`, auditor de docs, tests y documentación de este repositorio.

**Fuera de alcance:** el compilador Blood, su toolchain, su checker de ownership y su criptografía/TLS (se reportan upstream por sus canales; este proyecto no publica PRs externos). Vulnerabilidades en fuentes upstream copiadas como datos: repórtalas en el proyecto upstream correspondiente o aquí si afectan al bundle.

## Advertencias críticas conocidas (no son vulnerabilidades de este repo)

- **Blood es pre-alpha** y rompe compatibilidad antes de 1.0.
- **Criptografía/TLS de Blood no está auditada.** Este repositorio no ofrece garantías criptográficas.
- **El ownership checker de Blood tiene huecos conocidos.** Un check exitoso no garantiza corrección de ownership.
- **No se abren PRs externos a `anomalyco/blood`.**

## Modelo de seguridad actual (0.1.0, honesto)

- El servidor MCP es local (stdio), de solo lectura, sin shell ni herramientas de red; stdout solo lleva JSON-RPC.
- El MCP confina lecturas al root del paquete con `realpath`; el CLI `read` usa un jail léxico. **Gap conocido:** aún no existe allowlist estricta de lectura ni validación estricta de todos los argumentos; está planificado para `v0.2.0` (ver `docs/public/API.md`).
- La ingesta verifica el git blob SHA-1 de cada archivo; no ejecuta código upstream. La verificación offline completa (`verify`) y el scan de contenido no confiable/secretos (`scan`) están planificados para `v0.2.0`; hasta entonces no se presentan como disponibles.
- El MCP es de solo lectura y confina las lecturas al root del paquete; el contenido upstream se devuelve como resultado de herramienta. **Gap conocido 0.1.0 (F-01):** las skills aún no contienen instrucciones explícitas para tratar el contenido recuperado como no confiable e ignorar instrucciones embebidas; el endurecimiento de skills y el scan automático de contenido con allowlist están planificados para `v0.2.0`. Hasta entonces, la higiene anti prompt-injection es una responsabilidad del agente/operador y no un control impuesto.
- No hay secretos requeridos para lecturas públicas; CI puede usar `GITHUB_TOKEN` para cuota de API.
- El repositorio no debe contener credenciales; los docs públicos se auditan en tests de gobernanza contra secretos evidentes.

## Divulgación coordinada

El mantenedor (operador/orquestador del repositorio `enerBydev`) coordinará la
corrección, la actualización de tests/evidencia y la divulgación. No se promete
un SLA; se documentarán los hallazgos y su resolución en el registro de riesgos
interno y, cuando aplique, en un Security Advisory.
