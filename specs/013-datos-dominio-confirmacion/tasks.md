---
spec: spec.md
plan: plan.md
estimacion_total: ~300k tok · ~10 h
---

# Tareas: US-19, datos, dominio y confirmación

**Escribe**: el lead, inline y en orden: T002 a T005 comparten `ports.ts`, `main.ts` e `index.ts`, así que no hay
unidades disjuntas para escritores en paralelo. **Verifica**: `security`, nivel máximo, sobre T001 y T005.
**Estado**: hechas (2026-11-30), salvo el guion manual de `quickstart.md`, que pasa a #98 junto con B3.

Formato: `- [ ] T### [P] [US#] <entregable> — <ruta> · cierra: AC-n · nivel: <…> · est: <…> · verifica: <comando>`.
Todas van con test primero (constitución IV). Runner del CLI: `npm test -w @specmate/cli`; lint:
`npm run lint -w @specmate/cli`. Plantilla: `npm test --prefix templates/site`.

## Fase 1 · Base (bloquea al resto)

- [x] T001 [US1] Esquema `brief.credentials` (U1, **commit propio**, zona crítica): `BRIEF_KEYS`, parser `strict` con `SOURCED`, "uno sin confirmar no se publica", render como texto en el pie; el brief de ejemplo actual sigue pasando — `templates/site/src/lib/site.ts`, componente del pie, `templates/site/test/site.test.mjs` · cierra: D4-A (FR-005), AC-3 · nivel: máximo · est: 30k · 60 min · verifica: `npm test --prefix templates/site` · commit: 5764c05 · RED 7/8 unit y 1 render, GREEN 166 + 9

## Fase 2 · US1 (P1): confirmar datos y dominio y armar el brief

- [x] T002 [US1] Paso 5: `steps.business` con los campos de `data-model.md` y su validación ("`e164` `^\+\d{8,15}$` con los mismos dígitos que `display`", email con la regex del esquema, "URLs `https` sin credenciales", `days` de `DAYS` aceptando `lun`…`dom`, "`opens`/`closes` `HH:MM` juntos o ninguno", "nombre ≤ 60, frase ≤ 120, sobre ≤ 1.000, resto ≤ 280"), `credential:<id>` desde `CATEGORIES.required` con "no aplica", al menos un canal, `confirm <campo>|all`, cambiar desconfirma, `pick tagline`; comando `specmate data` y ayuda (U2) — `packages/cli/src/domain/business-data.ts`, `src/application/business-data-step.ts`, `src/application/ports.ts`, `src/cli/main.ts`, `src/cli/index.ts`, tests · cierra: AC-1, AC-4, AC-5, AC-6, AC-9 · nivel: estándar · est: 70k · 150 min · verifica: `npm test -w @specmate/cli` · commit: 3d63801 · 38 unit + 14 integración; RED no observado (módulo y comando no existían)
- [x] T003 [US1] Propuesta del paso 5: `parseProposal` admite los campos del paso 5 con cita (`quoteIn`); cita verificada → `found`, sin cita → `inferred`; no pisa confirmados; `profile propose` escribe `business` junto con `profile` y `references` en un `writeSteps` (U4) — `src/domain/business-profile.ts`, `src/application/business-profile-step.ts`, tests · cierra: AC-1 (FR-003) · nivel: estándar · est: 30k · 60 min · verifica: `npm test -w @specmate/cli` · commit: e4abe72 · RED 8/9, GREEN 739

## Fase 3 · US3 (P1): URL de Workers sin dominio propio

- [x] T004 [US3] Paso 12: `steps.domain` `own` (origen `https`, "solo origen (path `/`, sin query, hash ni credenciales)", `dns` `client|harvi|third-party`) o `workers` con la URL derivada de `SPECMATE_WORKERS_SUBDOMAIN` validada como etiqueta DNS; sin variable queda en falta y dice cómo cargarla; comando `specmate domain` y ayuda (U3) — `src/domain/site-domain.ts`, `src/application/domain-step.ts`, `ports.ts`, `src/cli/*`, tests · cierra: AC-10, AC-11 · nivel: estándar · est: 30k · 60 min · verifica: `npm test -w @specmate/cli` · commit: a08f294 · RED (módulo y comando ausentes), GREEN 765

## Fase 4 · US1 y US2 (P1): el brief y retomar

- [x] T005 [US1] [US2] Brief (U5, **commit propio**, zona crítica): faltantes listados por nombre y nada escrito; sha256 de cada `copiedTo` contra `steps.logo` (distinto o ausente → nombra el archivo, no escribe); mapeo `steps` → brief de `data-model.md`; sin `references`, `profile` ni `sections`; validación con `parseRelevamiento` importado del sitio (puerto `SiteBrief`); `writeBrief` atómico; `brief --check` sale 0 o 1; relevamiento anterior sin los pasos nuevos se lee vacío — `src/domain/brief.ts`, `src/application/brief-step.ts`, `src/infrastructure/node-site-brief.ts`, `node-relevamiento-store.ts`, `node-site-brand.ts`, `ports.ts`, `src/cli/*`, tests · cierra: AC-2, AC-3, AC-7, AC-8 · nivel: máximo · est: 60k · 120 min · verifica: `npm test -w @specmate/cli` · commit: eb5b6c9 · RED 7/7, GREEN 773. Desvío: `brief.image` se conserva del brief actual (el esquema lo exige y ningún paso lo llena)

## Fase 5 · Cierre

- [x] T006 Rol `client-reader` (campos del paso 5), skill `relevamiento` (pasos 5 y 12, `SPECMATE_WORKERS_SUBDOMAIN` con `setx`, cierre con `specmate brief`), `packages/cli/AGENTS.md` (filas `data`, `domain`, `brief`; variable nueva), proyección regenerada — `.agents/roles/client-reader.md`, `.agents/skills/relevamiento/SKILL.md`, `packages/cli/AGENTS.md`, `.claude/**` (generado) · cierra: FR-003, FR-011 · nivel: estándar · est: 15k · 30 min · verifica: `node tools/project.mjs claude --check` · commit: 4a3bbb3 · proyección al día
- [x] T007 Revisión `security` sobre T001 y T005: esquema y render del brief, import del validador del repo del sitio, texto del cliente como dato (OWASP LLM01) · cierra: zona crítica · nivel: máximo · est: 20k · 30 min · verifica: `Veredicto: aprobado` · Veredicto: aprobado (0 Crítico, 0 Alto, 3 Medio, 3 Bajo). Corregidos en ed76418: M2 (la cita debe contener el valor), B1 (credencial de otro rubro), B2 (host sin punto o IPv4). M3 refutado: valores y citas con forma de secreto ya se rechazan. M1 (`image.alt` sin confirmar) resuelto con la opción B: `imageAlt` es un campo obligatorio del paso 5 y el brief ya no copia el alt del brief de ejemplo. Abierto: B3 (`source` sin tope)
- [x] T008 Diferencial de `profile propose` y `--help` contra `main`, lint, build y la suite entera una vez (`npm test`, ~6 min); guion de `quickstart.md` sobre un cliente inventado · cierra: AC-1 a AC-11 · nivel: estándar · est: 20k · 40 min · verifica: `npm test` y `npm run build` · build exit 0; `npm test` exit 0 (CLI 773 + plantilla 709/710, 0 fallas, ~9 min) en 4a3bbb3; CLI 777 en verde tras ed76418. Diferencial contra main: `profile propose` igual salvo el mensaje de claves (suma `business`), `--help` solo agrega líneas. Pendiente: guion de `quickstart.md` sobre un sitio real (AC manual)

**AC sin tarea:** ninguno (AC-1 a AC-11 cubiertos). **`[P]`:** ninguna; comparten `ports.ts` y `main.ts`.
**`máximo`:** T001, T005 y T007, por zona crítica.

## Registro

- L1 — 2026-11-30 "seguimos con la US-019?"; ruta SDD (ticket #71). Spec Kit reinstalado v1.2.2 ("si lo vamos a seguir usando, reinstalemos").
- L2 — 2026-11-30 spec aprobada con D1-B, D2-A, D3-A, D4-A ("dale, seguí"); plan aprobado ("dale, aprobado, seguí con el tasking").
- L3 — 2026-11-30 M1: el developer eligió B ("B"): el alt de la imagen de portada se confirma en el paso 5 (`specmate data <slug> set imageAlt '<texto>'`, hasta 280).
