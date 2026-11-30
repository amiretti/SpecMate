# Tareas: US-18, secciones, logo y referencias

**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md)
**Escribe**: `developer` (nivel estándar) el CLI, por respaldo de contexto de la sesión del lead, como una sola cadena
(U1 → U5 comparten `ports.ts`, `main.ts` e `index.ts`); el lead escribe el rol y la skill · **Verifica**: `security`,
nivel máximo · **Estimación total**: ~200k tok · ~7 h
**Estado**: hechas (2026-11-30), salvo el AC manual de la skill (#88)

Todas van con test primero (constitución IV). Runner: `npm test -w packages/cli` (vitest); lint: `npm run lint -w packages/cli`.

- [x] T001 [developer] Catálogo de secciones, columna `sections` en `CATEGORIES` y tabla tipo → material (U1) — `packages/cli/src/domain/sections.ts`, `src/domain/business-profile.ts` y sus tests · cierra: FR-002, FR-003, AC-2 · est: 20k · 40 min · commit: 93b2ff0 · fix a736ade, d7d770f
- [x] T002 [developer] Paso de secciones: dominio, caso de uso y comando `specmate sections` (U2) — `src/domain/sections.ts`, `src/application/sections-step.ts`, `ports.ts`, `src/cli/*`, tests · cierra: FR-001, FR-004 a FR-006, AC-1 a AC-4 · est: 40k · 80 min · commit: 93b2ff0 · fix a736ade, d7d770f
- [x] T003 [developer] Paso del logo: dominio, puerto `SiteBrand` y adaptador, comando `specmate logo`, `isLogoResolved`, `logoForBrief` y contrato con `parseRelevamiento` (U3, **commit propio**) — `src/domain/logo.ts`, `src/application/logo-step.ts`, `src/infrastructure/node-site-brand.ts`, `ports.ts`, `src/cli/*`, tests · cierra: FR-007 a FR-010, AC-5 a AC-9, AC-14 · est: 50k · 100 min · commit: 93b2ff0 · fix a736ade, d7d770f
- [x] T004 [developer] Paso de referencias: dominio, caso de uso, comando `specmate references` y test de arquitectura sin red (U4) — `src/domain/references.ts`, `src/application/references-step.ts`, `src/cli/*`, `test/architecture.test.ts` o `test/no-network.test.ts` · cierra: FR-011 a FR-013, AC-10 a AC-13 · est: 35k · 70 min · commit: 93b2ff0 · fix a736ade, d7d770f
- [x] T005 [developer] Referencias propuestas: `parseProposal` admite `references`, cita con la URL verificada, `writeSteps` atómico, `profile propose` escribe los dos pasos (U5) · `packages/cli/AGENTS.md` y ayuda — `src/domain/business-profile.ts`, `src/application/business-profile-step.ts`, `src/infrastructure/node-relevamiento-store.ts`, tests · cierra: FR-011 (D5-B) · est: 25k · 50 min · commit: 93b2ff0 · fix a736ade, d7d770f
- [x] T006 [lead] Rol `client-reader` (clave `references`) y skill `relevamiento` (pasos 6, 7 y 10), con la proyección regenerada — `.agents/roles/client-reader.md`, `.agents/skills/relevamiento/SKILL.md`, `.claude/**` (generado) · cierra: FR-011, U6 · est: 10k · 20 min · commit: a788491 · fix a736ade
- [x] T007 Revisión `security` sobre T003 y T005 (archivo del cliente copiado al sitio; texto del cliente leído por un modelo, OWASP LLM01) · nivel: máximo · est: 15k · 25 min · Veredicto: cambios-pedidos (M1 shell injection, M2 copy before record, 4 Bajos) → seguimiento: aprobado (2026-11-26). Diferidos: B5 (SVG desproporcionado cuelga el build), B6 (logo viejo tras cambio de extensión), residual M2 (US-19 recalcula el sha256 de `copiedTo`)
- [ ] T008 Diferencial de `profile propose` y `--help` contra `main`, lint, build y la suite entera una vez, por el lead; AC manual con la skill sobre un cliente inventado · cierra: AC-1 a AC-14 · est: 15k · 30 min

**AC sin tarea:** ninguno. **AC `manual`:** la conversación de la skill (T008).

## Registro

- L1 — 2026-11-25 "Ok, arranquemos con US-18 entonces"; ruta SDD por zona crítica, aceptada ("dale, avisame cuando esté el borrador").
- L2 — 2026-11-26 spec aprobada ("dale, aprobala y seguí con el plan"); plan aprobado con la corrección de D7-B ("sí, dale").
- L3 — 2026-11-30 build y suite entera: exit 0 en 564 s (tools 83/83, CLI 678 + 2 skipped, plantilla 700/701 con 0 fail). Revisión Gentle AI (lentes riesgo y confiabilidad) sobre `93b2ff0..d7d770f`: aprobada y acusada; el rango entero no entró en el presupuesto del revisor. Avisos no bloqueantes: TOCTOU entre `lstat` y `rename` en `node-site-brand.ts:42-49`; renombre después de guardar el paso (`logo-step.ts:144`, el residual de M2); el número negativo enmascarado en `main.ts:604-607` podría verse en un mensaje.
