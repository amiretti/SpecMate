---
spec: spec.md
plan: plan.md
estimacion_total: ~300k tok · ~10 h
---

# Tareas: US-20, base de la biblioteca de secciones

**Escribe**: el lead, inline y en orden. T002 a T004 comparten el build de prueba (`test/lib/build.mjs`,
`template-copy.mjs` y las variantes de prueba), y T001 cambia los tokens que esos builds usan. No hay unidades disjuntas
para escritores en paralelo. **Verifica**: `qa` independiente (cambia un contrato que lee el CLI, riesgo ítem 3) y
`security` en nivel `máximo` (plantilla y CSP, zona crítica), una vez cada uno, al final.

Formato: `- [ ] T### [P] [US#] <entregable> — <ruta> · cierra: AC-n · nivel: <…> · est: <…> · verifica: <comando>`.
Todas van con test primero (constitución IV). Plantilla: `npm test --prefix templates/site` (~6 min; durante la tarea se
corre el test enfocado con `node --test test/<archivo>.test.mjs`). CLI: `npm test -w @specmate/cli` y
`npm run lint -w @specmate/cli`.

## Fase 1 · US2 (P1): contrato de tokens común (commit propio, es un contrato que consume el CLI)

- [x] T001 [US2] Contrato ampliado según `data-model.md`: "`secondary`/`on-secondary`, `tint`/`on-tint`,
  `inverse`/`on-inverse`" en `light` y `dark`, "`font.familyHeading` → `--font-heading`", "`font.size.display` →
  `--font-size-display`", "`TOKEN_PATHS` pasa de 28 a 42 hojas"; `PAIRS` rechaza un fondo sin su texto con
  `tokens.json: token "color.light.on-tint" is missing (pair of color.light.tint)`; valores inventados en el
  `tokens.json` de ejemplo con contraste ≥ 4,5 en cada pareja; `tokens.test.mjs` al día (hoy fija 21/7/28); el CLI suma
  las tres parejas a `CONTRAST_PAIRS` y `ColorName` (decisión 6) y un test de `tokens.integration.test.ts` muestra el
  token nuevo faltante por nombre — `templates/site/src/lib/tokens.ts`, `src/data/tokens.json`, `test/tokens.test.mjs`,
  `packages/cli/src/domain/contrast.ts`, tests del CLI · cierra: AC-5, AC-6, AC-7 · nivel: máximo · est: 40k · 90 min ·
  verifica: `node --test templates/site/test/tokens.test.mjs` y `npm test -w @specmate/cli` · commit: afbc7b7 · RED (export y 5 de integración), GREEN plantilla 731/732 (1 skip, 514 s), CLI 782

## Fase 2 · US1 (P1): sumar y combinar variantes por ruta

- [x] T002 [US1] Descubrimiento y composición: `src/lib/sections.ts` (`SECTION_TYPES`, `import.meta.glob`,
  `resolveComposition` con el error `section variant "services/NoExiste" does not exist in src/sections/`),
  `src/components/Sections.astro`, `SITE_COMPOSITION` en `scripts/site-env.mjs` y `astro.config.mjs` (sin la variable,
  la lista es vacía), `<Sections />` al final de `index.astro`, `src/sections/` vacía con un README de una línea;
  `consistency.test.mjs` exige `SECTION_TYPES` igual al del CLI; `test/lib/template-copy.mjs` (copia `src`, config y
  `public`, `node_modules` por junction) y `buildSite` acepta `composition` y `sections`; variante de prueba
  `test/fixtures/sections/services/Good.astro`; `sections-build.test.mjs` cubre AC-1, AC-2 y "sin composición el
  `index.html` no cambia" (D1) — `templates/site/...` · cierra: AC-1, AC-2 · nivel: estándar · est: 60k · 150 min ·
  verifica: `node --test templates/site/test/sections-build.test.mjs` y `packages/cli/test/section-types.test.ts` · commit: f74e037 · RED (módulo ausente; CSS filtrado en D1), GREEN plantilla 752/753 (1 skip, 509 s), CLI 783
- [x] T003 [US1] Control de la biblioteca: `test/lib/section-rules.mjs` devuelve `{file, line, rule}` para "carpeta de
  tipo desconocida", "nombre `^[A-Z][A-Za-z0-9]*$`", literal (reusa `findLiterals` sobre cada `<style>`), `style=`,
  `is:global` o `:global(`; `sections-rules.test.mjs` lo aplica a `src/sections/` (cero hallazgos) y a fixtures que
  fallan (`servicios/`, nombre en minúscula, `color: #333`, `font-size: 18px`, `padding: 12px`); el caso de AC-4 (dos
  variantes, el estilo de una no toca a la otra) se mide en el navegador sobre el build de T002 —
  `templates/site/test/...` · cierra: AC-3, AC-4, AC-8 · nivel: estándar · est: 40k · 90 min · verifica:
  `node --test templates/site/test/sections-rules.test.mjs` · commit: a077f07 · RED 10/13 (control vacío); AC-4 falla con `is:global` en Good; GREEN plantilla 765/766 (1 skip, 485 s), CLI 783

## Fase 3 · US3 (P1): verificar una variante sola

- [x] T004 [US3] Control `scripts/controls/weight.mjs` ("HTML + CSS + JS del build, menos el de un build con composición
  vacía, ≤ 30 KB") con su mutación en `test/lib/mutations-*.mjs` y su caso en `controls-isolation`;
  `scripts/verify-section.mjs <tipo>/<Variante> [--from <dir>]` con el brief inventado `test/fixtures/sites/section.mjs`
  y los controles `a11y`, `behavior`, `html` y `weight`; variantes de prueba `services/LowContrast` y
  `services/InlineScript`; `sections-verify.test.mjs`; `templates/site/AGENTS.md` y la sección de controles al día —
  `templates/site/...` · cierra: AC-9, AC-10 · nivel: máximo (CSP) · est: 60k · 150 min · verifica:
  `node --test templates/site/test/sections-verify.test.mjs templates/site/test/controls-isolation.test.mjs` · commit: 9bcdcd2 ·
  RED 3 (weight que siempre pasa); GREEN plantilla 777/778 (1 skip, 461 s), CLI 783

## Fase 4 · Cierre

- [x] T005 Verificación contra AC y gates: `npm test` (plantilla y CLI, una sola corrida, con conteo y duración), lint,
  `quickstart.md` pasos 1 a 6; `qa` independiente y `security` en nivel `máximo` · cierra: AC-1 a AC-10 · nivel: máximo ·
  est: 60k · 60 min · verifica: los reportes con `Veredicto: aprobado` · `qa` y `security` aprobados; suite completa verde
  (495 s: plantilla 779/780 con 1 skip, CLI 783/785 con 2 skip, tools 83/83), lint OK; quickstart 2 a 6 OK (5: `index.html`
  idéntico al de 9662373); arreglos en el commit siguiente (ver L7); seguimiento en #107

## Registro

- L1 (2026-12-01) Spec aprobada: "sí, aprobada"; D1 = solo variantes de prueba.
- L2 (2026-12-02) Plan aprobado: "sí, perfecto", con el desvío de la decisión 6 (el CLI suma tres parejas de contraste;
  FR-010 sigue valiendo para la lista de tokens).
- L3 (2026-12-02) T001 hecha. Desvío menor: `design-tokens.ts` trata `font.familyHeading` como tipografía (sin eso, `specmate
  tokens` la convertía como longitud y la rechazaba); `COLOR_NAMES` de `apply-client-tokens.ts` suma los seis colores.
- L4 (2026-12-02) T002, dos desvíos del plan, mismo resultado:
  - **Decisión 1:** `import.meta.glob`, eager o lazy, mete en la página el CSS de todas las variantes, aun las que la
    composición no nombra (lo detectó el test de D1). Se reemplaza por el módulo virtual `virtual:specmate/sections`
    (`scripts/sections-plugin.mjs`), que importa solo las nombradas, encontradas por su ruta y sin registro.
  - **Decisión 3:** el control de que `SECTION_TYPES` sea igual en la plantilla y en el CLI va en
    `packages/cli/test/section-types.test.ts` y no en `consistency.test.mjs`: los tests de la plantilla viajan al repo
    de cada cliente, que no tiene el CLI.
- L5 (2026-12-02) Revisión de T002 aprobada (lente confiabilidad) con 4 avisos no bloqueantes, resueltos en 53e1cc3: línea base
  de D1 construida en el test, limpieza de copias y temporales, par esperado de cada color escrito a mano. T003: la
  variante `about/Plain` y `text-transform: uppercase` en Good sirven al caso de AC-4 (control positivo).
- L6 (2026-12-02) Revisión del tramo 7d87aae..6691c01 declinada por el developer. T004: la verificación aislada encontró
  un defecto real en la variante de prueba Good (el h2 repetía el nombre del negocio: `unique-landmark` de html-validate);
  ahora tiene título propio. `check:weight` no entra en `npm run controls` (no hay build sin sección con qué comparar);
  corre en `verify:section`, `controls-static` y `controls-isolation`. Script nuevo: `npm run verify:section`.
- L7 (2026-12-03) Revisión del tramo 7d87aae..2d6e437 aprobada (lente confiabilidad), con 3 avisos que pasaron a T005
  como sondas. T005: `qa` y `security` en nivel máximo aprobaron; su guard no les deja correr `node`, así que el lead corrió
  los pasos 2 a 5 del quickstart. Arreglado en T005: un NUL literal en `sections-plugin.mjs` (git lo trataba como binario
  y ocultaba su diff); hojas de estilo importadas en el frontmatter o con `<link>` escapaban de la variante sin que la
  regla avisara (FR-008, hallazgo Medio de `security`); `verify:section` ahora aplica las reglas de la biblioteca antes de
  construir. El resto (evasiones de `style=`, baseline equivocada en `check:weight`, copia temporal tras SIGINT, mayúsculas
  en Windows, composición duplicada) va a #107.
