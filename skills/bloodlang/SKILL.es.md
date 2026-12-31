---
name: bloodlang-es
description: >-
  Guia de entrada en espanol para Blood/BloodLang (anomalyco/blood): lenguaje, CLI, toolchain, editor, verificacion, seguridad y ecosistema (Bloodshot, Switchblade, Bleed, Blood Web, Thorn). Redirige a las skills bloodlang* en ingles, que son las canonicas. Usar para cualquier tarea de Blood en espanol.
metadata:
  stack: bloodlang
  language: es
  blood_pinned: "v0.0.28"
---

# BloodLang SuperSkill — entrada en español

Esta skill es la puerta de entrada en español. El contenido técnico canónico está en
las skills `bloodlang`, `bloodlang-language`, `bloodlang-cli`,
`bloodlang-compiler`, `bloodlang-verify` y `bloodlang-ecosystem` (en inglés, como la
documentación oficial). Carga primero `bloodlang` y sigue su tabla de enrutamiento.

## Acceso rápido

```sh
bloodlang status                     # versión del bundle y Blood fijado
bloodlang guide ownership            # tarjeta oficial de guía
bloodlang search "efectos needs fails" --scope guide
bloodlang route "texto de la tarea"  # qué skill cargar
```

Si `bloodlang` no está en el PATH: `node <blood-super-skill>/tools/cli.mjs …`.
Las mismas funciones están disponibles como herramientas MCP `bloodlang_*`
(`bloodlang_search`, `bloodlang_read`, `bloodlang_guide`, `bloodlang_route`,
`bloodlang_status`).

## Reglas clave (resumen)

- Blood está en **pre-alpha**: rompe compatibilidad antes de 1.0; fija la versión del
  proyecto con `toolchain` y verifica con `blood --version`.
- Criptografía/TLS **no auditada** (`std.crypto`, `pkg/tls`, `pkg/jwt`, `pkg/bls`,
  `pkg/kzg`, `pkg/merkle`, `pkg/secp256k1`): no usar en producción; usar el backend
  AWS-LC (`crypto.awslc`/`tls.awslc`) o TLS externo (Caddy/nginx/Cloudflare).
- Bucle del agente: editar → `blood test -k …` → `blood check` + `blood lint`
  (+ `blood build`); muestra siempre la salida real.
- **No se abren PRs externos** en `anomalyco/blood`; los bugs se reportan por issues
  con reproducción mínima. Seguridad por GitHub Security Advisories.
- El conocimiento de `knowledge/upstream/` es una instantánea verificada con SHA-1;
  no se edita a mano. Para actualizar: `node tools/cli.mjs sync` (o el workflow de
  CI), luego `npm test && node tools/cli.mjs validate`.

## Dónde está todo

- Guías oficiales: `knowledge/upstream/blood-core/docs/guide/`.
- Skill oficial del lenguaje: `knowledge/upstream/blood-core/skills/blood/SKILL.md`.
- Paquetes: `knowledge/upstream/blood-core/pkg/README.md`.
- Ecosistema completo y dossier de fuentes:
  `knowledge/community/2026-12-30-ecosystem-sources-dossier.md`.
- Procedencia de cada fuente: `knowledge/PROVENANCE.md` y `shared/sources.json`.