---
spec: spec.md
plan: plan.md
estimacion_total: ~1,25M tok · ~5 sesiones · ~2.800 líneas
---

# Tareas: US-25, construcción del sitio desde el relevamiento

**Escribe**: el lead, inline y en orden, salvo T008 (`frontend`, nivel máximo), que corre **en paralelo** con T005 a
T007. Son unidades disjuntas: T008 toca solo la plantilla y nunca `site.ts`, y T005 a T007 tocan solo el CLI, después de
que T002 congeló el contrato del brief. **Verifica**: `security`, nivel máximo, sobre T002, T005 a T007 y T009 (T010), y
`qa` con una sola corrida completa (T014).
**Estado**: tareas aprobadas por el developer (2026-12-13: "sí, aprobado, comencemos"). PR 1 (T001 a T004 y las correcciones de las revisiones) mergeado como #120 (`42c025c`, 2026-12-14). T005 a T010 hechas en la rama, con `security` aprobada y M1 a M4 corregidos. Los PR 2 y 3 van en uno solo (developer, 2026-12-30). T011 a T015 hechas; PR 4 mergeado como #126 (`fad0995`).

Formato: `- [ ] T### [P] [US#] <entregable> — <ruta> · cierra: AC-n · nivel: <…> · est: <…> · verifica: <comando>`.
Todas van con test primero (constitución IV): un test rojo por regla y uno por comando existente que se toca. Plantilla:
`node --test templates/site/test/<archivo>.test.mjs`; CLI: `npm test -w @specmate/cli`; e2e:
`npm run test:e2e -w @specmate/cli`; lint: `npx biome check .` en la plantilla y `npm run lint -w @specmate/cli`. Formas
y topes: [data-model.md](./data-model.md). Comandos: [contracts/cli.md](./contracts/cli.md).

**Entregas (PRs encadenados, spec §7)**: PR 1 = T001, T003, T004 · PR 2 y 3, juntos = T002, T005 a T009 ·
PR 4 = T011 a T013. T010 y T014 corren antes del merge del PR que cubren.

## Fase 1 · Base: contratos congelados (bloquea al resto)

- [x] T001 Archivo de composición en la plantilla. `parseComposition` acepta la forma de archivo
  `{ "$schemaVersion": 1, "sections": [{ "key", "reason", "custom"? }] }` con las reglas de `data-model.md`:
  - `key`: "`"<tipo>/<Variante>"` con `<tipo>` de `SECTION_TYPES`, o `"a-medida/<Nombre>"`; un tipo por composición;
    el archivo existe".
  - `reason`: "Obligatorio, de 1 a 200 caracteres visibles".
  - `custom`: "`true` si y solo si `key` empieza con `a-medida/`".

  El build lee `composition.json` de la raíz del repo del sitio por defecto, y `SITE_COMPOSITION` queda como override.
  Sin archivo usa `DEFAULT_COMPOSITION`. Con un archivo inválido falla nombrando `composition.json` y el índice. Un test
  fija que los builds de variantes con `SITE_COMPOSITION` siguen iguales. Comentario de #112 actualizado.
  Rutas: `templates/site/src/lib/sections.ts`, `templates/site/scripts/{site-env,sections-plugin}.mjs`,
  `templates/site/test/sections-composition-file.test.mjs` · cierra: AC-1 y AC-3 (lado plantilla; FR-002) ·
  nivel: estándar · est: 60k · 90 min · verifica: `node --test templates/site/test/sections-composition-file.test.mjs`
  y `node --test templates/site/test/sections-default.test.mjs`
  · **hecha**:
  - Rojo 11/14, verde 14/14.
  - `sections`, `sections-default`, `sections-build` y `sections-verify`: 50/50.
  - Biome limpio y `astro check` sin errores.
  - **Desvío:** un objeto pasado a `parseComposition` ahora es la forma de archivo, y su mensaje pasa de
    `composition: must be a list…` a `composition.json: unknown key "…"`. El test de `sections.test.mjs` cubre las
    dos formas.
  - **Claves `a-medida/`:** quedan para T008; por ahora `custom` sobre una variante de la biblioteca falla.
- [x] T002 `brief.custom` en el esquema (**commit propio**, zona crítica: esquema del brief). La forma es
  "`{ [Nombre]: { title, text | items, source, confirmedBy } }`, con los topes de `TEXT_LIMITS` de una sección libre",
  y "lo sin confirmar no se publica". Sin `source`, con una clave de más o con un tope pasado, falla nombrando la ruta,
  con un caso por campo. `team`, `gallery`, `prices` y `testimonials` no cambian de forma (un test lo fija). El cruce
  "una clave que no nombra una sección a medida de la composición rompe el build" es de T008.
  Rutas: `templates/site/src/lib/site.ts`, `templates/site/test/brief-custom.test.mjs` · cierra: AC-7 (custom; FR-007) ·
  nivel: máximo · est: 60k · 90 min · verifica: `node --test templates/site/test/brief-custom.test.mjs` y
  `node --test templates/site/test/brief-lists.test.mjs`
  · **hecha**:
  - Rojo 15/15, verde 15/15.
  - `brief-lists`, `brief-image`, `brief-limits`, `site` y `brief-photos`: 284 pass, 2 skip, 0 fail.
  - CLI 788 pass, 2 skip; Biome limpio y `astro check` sin errores.
  - Una clave de `custom` tiene que ser un nombre de componente (`COMPONENT_NAME`, el mismo patrón de una variante).
  - **Hallazgo:** importar `sections.ts` desde `site.ts` rompía 5 tests del CLI, porque el CLI carga `site.ts` solo.
    El patrón quedó definido en `site.ts` y `sections.ts` lo importa de ahí.

## Fase 2 · US1 (P1): componer el sitio desde el relevamiento

- [x] T003 [US1] Dominio de la composición: la tabla base y la validación de cambios.
  - **Base:** el orden y los tipos salen de `steps.sections` más horarios, ubicación y contacto del paso de datos.
  - **Variante base:** sale de una tabla por `goal.action` ("`quote` lleva `contact/Banda` y `book` lleva
    `hero/Centrada`"); lo que no figura usa `Clasica`. Cada variante lleva su motivo (por ejemplo "objetivo:
    presupuesto").
  - **Recálculo:** la base se recalcula si cambia el rubro, el objetivo o las secciones.
  - **Rechazo de un cambio, nombrando el elemento:** "un tipo fuera de la composición", "una variante sin archivo en
    `src/sections/<tipo>/` del sitio" (vía un puerto) y "un motivo vacío o de más de 200 caracteres".
  - **Orden:** `order` valida que nombre los mismos tipos.
  - Sin modelo y sin red. 100 % de ramas.

  Rutas: `packages/cli/src/domain/composition.ts`, `packages/cli/test/composition.test.ts` · cierra: AC-2 (FR-001,
  FR-003) · nivel: estándar · est: 80k · 2 h · verifica: `npx vitest run packages/cli/test/composition.test.ts` (desde
  `packages/cli`)
  · **hecha**:
  - Rojo: el módulo no existía. Verde 23/23, con `architecture` 30/30; lint limpio.
  - `remove` se guarda como un `order` más corto, sin un campo nuevo en `steps.composition`.
  - Si cambian las secciones de la base, se descartan el orden y los cambios de un tipo que salió.
  - **Cobertura:** el developer aprobó sumar `@vitest/coverage-v8@5.1.0` (MIT; entran 12 paquetes, todos MIT;
    `npm audit --omit=dev` sin vulnerabilidades) y el script `npm run coverage -w @specmate/cli`.
  - La primera medición dio 90,62 % de ramas. Con 3 tests más de `parseCompositionStep`, `composition.ts` llegó al
    100 % (126/126 ramas).
- [x] T004 [US1] Comando `specmate compose <slug> [propose | set | order | remove | confirm]`, según
  `contracts/cli.md`.
  - **Estado:** sin subcomando muestra la base, los cambios propuestos y confirmados, y el motivo de cada sección.
  - **`propose`:** lee stdin (tope 64 KB), valida entero y no escribe nada si algo falla (exit 1 nombrando el campo);
    lo propuesto queda `found`.
  - **`set`, `order` y `remove`:** quedan confirmados.
  - **`confirm`:** rechaza "un tipo repetido o una sección sin datos confirmados (`hasSection` falso con el brief
    armado)", nombrándolos, y escribe `composition.json` en la raíz del sitio desde la base más lo confirmado.
  - **Persistencia:** `steps.composition` (`base`, `changes`, `order`) va en `relevamiento.json` con
    `RelevamientoStore.writeSteps`.
  - **Tests de integración:**
    - AC-1: la composición confirmada construye el sitio con esas secciones en ese orden.
    - AC-3: con `set`, `order` y `remove` más `confirm`, `git status` en el sitio muestra solo `composition.json` y
      `relevamiento.json`.
    - `no-model` y `no-network` cubren el comando nuevo.
    - Un test fija `sections` y `brief` como estaban.
  - **Docs:** `packages/cli/AGENTS.md` y la ayuda del comando.

  Rutas: `packages/cli/src/application/compose-step.ts`, `packages/cli/src/infrastructure/node-site-composition.ts`,
  `packages/cli/src/cli/main.ts`, `packages/cli/test/compose.integration.test.ts`, `packages/cli/AGENTS.md` · cierra:
  AC-1, AC-2, AC-3 (FR-001 a FR-003) · nivel: estándar · est: 120k · 3 h · verifica: `npm test -w @specmate/cli` y
  `npm run lint -w @specmate/cli`
  · **hecha**:
  - Rojo 9/11 (los 2 que pasaban: errores de uso, y el symlink, que se saltea sin privilegio).
  - Verde 11/11. CLI 822 pass, 2 skip (antes 788); lint limpio.
  - `brief` 9/9, sin cambios de comportamiento: `briefInputs` se extrajo de `siteBrief` para reusarlo.
  - **Desvío (orden de los pasos):** `compose` necesita el brief listo, porque lo arma en memoria y lo lee con el
    `site.ts` y el `sections.ts` del sitio. Por eso va **después** de `content`; el quickstart §1 lo pone antes.
  - Solo `confirm` escribe `composition.json`; `set`, `order` y `remove` guardan el paso (quickstart §3).
  - AC-1 con el build real queda cubierto por T001 (plantilla) y por el e2e de T011.

### Observaciones de las revisiones nativas del PR 1 (corregidas, 2026-12-13)

El developer pidió corregirlas y sumarlas al PR ("corregí esas observaciones y agregalas al pr tmb"). Cada una lleva
su test, visto en rojo antes del arreglo:

- **`confirm` todo o nada:** escribe `composition.json` antes de guardar el paso. Si no puede escribirlo,
  `relevamiento.json` no cambia (test con `composition.json` como carpeta).
- **Sin `src/sections/`:** `SpecmateError` que nombra la carpeta, en vez del ENOENT crudo.
- **Mostrar tras un cambio de secciones:** sin subcomando, `compose` anuncia lo que la próxima escritura descarta,
  sin decir que ya se descartó.
- **Test de orden de T001:** compara contra la lista exacta de ids.
- **Caracteres ocultos en el motivo:** la plantilla rechaza control, bidi e invisibles en `reason`, como el CLI.
- **Umbral de cobertura:** `npm run coverage` falla si `composition.ts` baja del 100 %. Se probó con un umbral
  imposible: exit 1.
- **Resultado:** CLI 827 pass, 2 skip; plantilla, composición 15/15 y `sections*` 46/46; lint y `astro check` limpios.

### Observaciones de la tercera revisión nativa (corregidas, 2026-12-13)

El developer aprobó corregir la 1, la 2 y la 4 y sumarlas al PR #120:

- **Variantes de la tabla:** `confirm` verifica que todas las variantes, las de la tabla incluidas, tengan archivo en
  la biblioteca del sitio (`requireFiles`). Sin eso, falla nombrándola y no escribe nada.
- **Guardado del paso que falla:** si falla después de reemplazar `composition.json`, el error lo dice y pide volver a
  correr `confirm`. Test con `relevamiento.json` de solo lectura; corre solo en Windows.
- **`confirm <tipo>` como proceso:** confirma solo ese tipo, y sin nada pendiente falla nombrándolo.
- **Queda para otra historia:** un sitio anterior a este cambio no lee `composition.json`, y para avisarlo hay que
  detectar la versión de la plantilla del sitio.
- **Resultado:** rojo 3 (el de `confirm <tipo>` ya pasaba: era cobertura). Verde: composición 43/43; CLI 831 pass,
  2 skip; `npm run coverage` con exit 0; lint limpio.

## Fase 3 · US2 (P1): contenido propuesto por los agentes, con fuente (zona crítica)

- [x] T005 [US2] Validación de `content propose` (dominio). Las seis listas de `data-model.md` (`sections`, `team`,
  `prices`, `testimonials`, `gallery`, `custom.<Nombre>`), cada ítem con `value`, `source`, `quote` y `state`.
  - **Fuente y cita:** "Todo `source` es un archivo del inventario". "La `quote` tiene que estar literal en un
    `.txt`/`.md`; si no, **se rechaza el ítem nombrándolo**" (por ejemplo `team[0].quote`); a diferencia de `profile`,
    no lo deja inferido.
  - **Fotos:** `photo` es un número de foto del inventario (`domain/choice.ts`).
  - **Topes:** los textos pasan los topes del brief (`TEXT_LIMITS`).
  - **Testimonios:** se rechaza uno "cuya `source` nombre una plataforma de reseñas, o cuyo autor no tenga `given`"
    (misma guarda y misma forma de autor que `site.ts`, #113 y #114).
  - **Atomicidad:** la propuesta se valida entera y una inválida no escribe nada (exit 1 nombrando el campo; "el resto
    no queda confirmado").
  - **Reuso:** `domain/quote.ts` y `text-safety.ts`.
  - **Tests:** un caso por regla y por campo publicable; 100 % de ramas.

  Rutas: `packages/cli/src/domain/content.ts`, `packages/cli/test/content.test.ts` · cierra: AC-4, AC-5 (FR-004,
  FR-005) · nivel: máximo · est: 120k · 3 h · verifica: `npx vitest run packages/cli/test/content.test.ts` (desde
  `packages/cli`)
  · **hecha**: `content.ts` al 100 % de ramas, con umbral en `vitest.config.ts`.
- [x] T006 [US2] Comando `specmate content <slug> [propose | confirm <destino>[<n>]|all | remove <destino><n>]` y copia
  de fotos.
  - **Estado:** sin subcomando muestra cada ítem con su estado, su fuente y su cita, y las fotos del inventario
    numeradas con el aviso de baja resolución.
  - **`confirm`:** una foto confirmada se copia en dos fases (`stage` y después `commit`, como `node-site-brand.ts`) a
    "`src/assets/photos/<team|gallery>-<sha8>.<ext>`", con el sha256 del inventario y sin seguir links. Una foto que
    cambió desde el inventario falla nombrándola.
  - **`remove`:** "si es una foto ya copiada, borra la copia".
  - **Tests:** integración con una foto por número (nombre propio, nunca el del cliente; AC-6) y con un link simbólico
    (rechazado). `no-model` y `no-network` cubren el comando. Un test fija `logo` como estaba.
  - **Docs:** `packages/cli/AGENTS.md` y la ayuda.

  Rutas: `packages/cli/src/application/content-step.ts`, `packages/cli/src/infrastructure/node-site-photos.ts`,
  `packages/cli/src/cli/main.ts`, `packages/cli/test/content.integration.test.ts`, `packages/cli/AGENTS.md` · cierra:
  AC-4, AC-6 (FR-004, FR-006, FR-010) · nivel: máximo · est: 130k · 3 h · verifica: `npm test -w @specmate/cli`
  · **hecha**:
  - Los tests de links usan una carpeta enlazada (junction): un link a un archivo pide un privilegio que Windows no da,
    y el test salía en verde sin probar nada.
- [x] T007 [US2] `specmate brief` publica el contenido.
  - **Qué escribe:** `buildBrief` escribe `team`, `gallery`, `prices`, `testimonials`, `sections` y `custom` desde
    `steps.content` confirmado, con `source` y `confirmedBy`; la `photo` del brief es la ruta copiada.
  - **Qué no:** lo no confirmado no se escribe.
  - **Validación:** con `parseRelevamiento` antes de escribir.
  - **Fuera de este paso:** "Sobre el negocio" sigue en el paso de datos de US-19.
  - **Tests:** uno por campo publicable, y uno que fija el brief anterior sin `steps.content`.

  Rutas: `packages/cli/src/domain/brief.ts`, `packages/cli/test/brief.integration.test.ts` · cierra: AC-7 (FR-007) ·
  nivel: máximo · est: 90k · 2 h · verifica: `npm test -w @specmate/cli` y `npm run lint -w @specmate/cli`
  · **hecha**:
  - Rojo 9 de comportamiento nuevo; CLI 989 pass, 2 skip, 0 fail (19 s); Biome y tipos limpios.
  - Lo solo propuesto no frena el brief ni aparece en `--check`: lo muestra `specmate content`.
  - **Revisión nativa de T006 y T007 (aprobada, 2026-12-29), cuatro observaciones corregidas:** `brief` recalcula el
    sha256 de cada foto copiada; si falla el renombre de una foto, vuelve el paso anterior y `confirm` se puede
    repetir; confirmar un texto no abre la carpeta del cliente; `content-step.test.ts` prueba esos fallos.

## Fase 4 · US3 (P2): sección a medida

- [x] T008 [P] [US3] Sección a medida en la plantilla. **Ruta: `frontend`**, en paralelo con T005 a T007; no toca
  `site.ts` ni nada del CLI.
  - **Resolución:** `sections-plugin` resuelve `a-medida/<Nombre>` en `src/sections/a-medida/<Nombre>.astro` del
    sitio.
  - **Marca:** sin la marca `custom: true`, o con `custom` sobre un tipo de biblioteca, el build falla nombrándola.
  - **Reglas:** `section-rules.mjs` aplica las mismas reglas y además `literal text` ("un texto visible fuera de `{}`
    falla").
  - **`verify:section`:** la acepta con `--from`.
  - **Cruce con el brief:** "una clave [de `brief.custom`] que no nombra una sección a medida de la composición rompe
    el build".
  - **Tests:**
    - AC-8: una a medida marcada pasa las reglas, `a11y`, `behavior`, `html` y peso.
    - AC-9: una con color suelto, una con texto literal y una sin marca fallan, cada una nombrándola.
  - **Docs:** `src/sections/README.md` y `templates/site/AGENTS.md`.

  Rutas: `templates/site/src/lib/sections.ts`, `templates/site/scripts/{sections-plugin,verify-section}.mjs`,
  `templates/site/test/lib/section-rules.mjs`, `templates/site/test/sections-a-medida.test.mjs`,
  `templates/site/test/fixtures/` (a medida de prueba), `templates/site/src/sections/README.md`,
  `templates/site/AGENTS.md` · cierra: AC-8, AC-9 (FR-008, FR-009) · nivel: máximo (controles de verify, §5) ·
  est: 150k · 3 h · verifica: `node --test templates/site/test/sections-a-medida.test.mjs`,
  `node --test templates/site/test/sections-rules.test.mjs` y `npx biome check .` en la plantilla
  · **hecha** por `frontend` (máximo). El lead volvió a correr su verificación:
  - Rojo 26/33 en `sections-a-medida`.
  - Verde: los 7 archivos de `verifica` más `chrome-rules` dan 126/126, 0 skip, 77 s. Biome limpio y
    `astro check` sin errores.
  - **Marca en la forma de lista:** `{ "key": "a-medida/<N>", "custom": true }`. Un `"a-medida/X"` suelto falla.
  - **Cruce con el brief:** `checkCustomContent` en `sections.ts`, llamado desde `Base.astro`. Una clave sin confirmar
    no rompe el build, porque `site.custom` trae solo lo confirmado.
  - **Desvío 1:** `verify-section` falla con "renders nothing" si una a medida no pinta nada. Es un control que no
    puede pasar sin medir (VI).
  - **Desvío 2:** `literal text` mira el texto visible, no los atributos (`alt`, `aria-label`). Queda para `security`
    (T010).
  - **Nota:** un script truncó `section-rules.mjs` y el agente lo reescribió. El lead revisó el diff (131+/9-,
    todo aditivo) y no se perdió nada.
- [x] T009 [US3] La sección a medida en el CLI.
  - **`compose`:** `compose propose` y `set` aceptan `"type": "a-medida"` y escriben `custom: true`; el estado imprime
    "a medida · se cotiza".
  - **`content`:** `content` acepta `custom.<Nombre>` solo si ese nombre está en la composición.
  - **`brief`:** el brief lo publica en `brief.custom`.
  - **Tests:** integración de punta a punta con la a medida de prueba de T008.

  Rutas: `packages/cli/src/domain/{composition,content,brief}.ts`, `packages/cli/src/application/compose-step.ts`,
  sus tests · cierra: AC-8 (marca en composición e informe; FR-008) · nivel: estándar · est: 60k · 90 min ·
  verifica: `npm test -w @specmate/cli`
  · **hecha**:
  - Rojo 14, verde: CLI 1010 pass, 2 skip, 0 fail (22 s); Biome y tipos limpios.
  - **Orden de los pasos:** alcanza con proponer la sección en `compose` para que `content` tome su contenido;
    `compose confirm` exige ese contenido confirmado. Así ninguno de los dos pasos espera al otro.
  - Puede haber varias; se nombran `a-medida/<Nombre>` en `order`, `confirm` y `remove`, y entran al final.
  - Un `custom.<Nombre>` confirmado sin su sección en `composition.json` es un faltante de `brief`: rompería el build.
    Mira el archivo y no el paso, porque solo `compose confirm` lo escribe (revisión nativa, 2026-12-30).
  - El build real con una a medida cargada por el CLI queda para el e2e de T011; acá la aceptan `parseComposition` y
    `checkCustomContent` de la plantilla.
- [x] T010 Revisión `security` (bloqueante) sobre T002, T005 a T007 y T009. Cubre la ruta del archivo del cliente al
  repo del sitio (links, nombres, sha), las citas como dato, el escape de `brief.custom` y la guarda de plataformas. Un
  Crítico o Alto frena el merge del PR 2. Tope de 2 vueltas. Ruta: `security` · cierra: AC-4 a AC-7 (verificación de
  zona crítica) · nivel: máximo · est: 100k · 1 h · verifica: `Veredicto: aprobado` en el reporte
  · **hecha** por `security` (máximo, 2026-12-29), sobre `335e540`. **Veredicto: aprobado**, sin Críticos ni Altos:
  - **M1, corregido:** `brief` y `compose` se colgaban con una sección libre cuyo título empieza con "título".
  - **M2, corregido:** `content` muestra el autor de un testimonio como se publica y avisa si el nombre tiene varias
    palabras y falta el apellido (#114).
  - **M3, corregido en el CLI y en `site.ts`:** `opiniones_google.txt` y `googlemaps.txt` pasaban la guarda. El resto
    de #113 (otras plataformas, `context`) sigue abierto.
  - **M4, corregido (2026-12-30):** `literal text` no veía el texto fijo en atributos (`alt`, `aria-label`, `title`), en
    `{'texto'}`, en constantes ni en `content:` de CSS. Ahora lee el árbol del compilador de Astro
    (`templates/site/test/lib/literal-text.mjs`), sin dependencias nuevas, y ante la duda falla. No ve lo que escribe un
    `<script>` ni el texto de un módulo `.ts` o un componente importado.
  - **Dependencias (2026-12-30):** `overrides` de `css-select`, `domutils` y `css-what` en la plantilla, porque `svgo` 4.1.0
    (vía Astro) fija versiones con avisos altos y `check:deps` fallaba. Con ellos pasan la suite completa y la prueba de
    punta a punta de un sitio nuevo. Se sacan cuando `svgo` tome las versiones corregidas.
  - **B1:** la cita prueba que la frase existe, no que respalde el valor; lo controla Harvi, que ve los dos juntos.
  - **B2:** la guarda de plataformas mira solo `testimonials`, no `sections`, `team` ni `custom`.
  - **B3:** `verifyQuotes` normaliza el archivo entero por cada cita (costo acotado por los topes).
  - **B4:** la foto se copia con sus metadatos, que pueden traer la ubicación, al repo del sitio; no a `dist/`.

## Fase 5 · US4 (P2): tres rubros construidos con la biblioteca

- [x] T011 [US4] Tres rubros inventados de punta a punta.
  - **Rubros:** `restaurante` (`book`), `taller-mecanico` (`quote`) y `ferreteria` (`visit`), con acciones distintas
    (plan, decisión 7).
  - **Fixtures:** una carpeta de cliente inventada por rubro, con textos y fotos chicas, y las propuestas fijas del
    agente (`profile.json`, `compose.json`, `content.json`).
  - **e2e:** una sola instalación para los 3. Corre `new`, `inventory`, los pasos de US-17 a US-19, `compose`,
    `content`, `brief`, `npm run build` y `npm run controls`, todo en verde.
  - **Asertos:** todo texto y foto del brief publicado tiene `source` y `confirmedBy`; las tres composiciones difieren.
  - Sin datos reales (XII).

  Rutas: `packages/cli/test/fixtures/rubros/`, `packages/cli/test/e2e/rubros.e2e.test.ts` · cierra: AC-10 (FR-011,
  SC-001, SC-002) · nivel: estándar · est: 150k · 3 h · verifica: `npm run test:e2e -w @specmate/cli`
  · **hecha** (2026-12-30): `rubros` 5/5 (338 s) y `new` 1/1 (871 s), en dos corridas. Desvíos:
  - Cada sitio corre `npm run check:<control>`: `npm run controls` mide los ejemplos de la plantilla, no el sitio.
  - Al mirar los sitios a 360 px, el botón de WhatsApp desbordaba y los teléfonos y precios se cortaban: corregido, con
    `narrow-screen.test.mjs` sobre todas las variantes.
  - Los tres mostraban la foto de portada de la plantilla: T015.
- [x] T015 [US4] Foto de portada del cliente (plan, decisión 9; pedida por el developer el 2026-12-30). `cover` en
  `content`, `brief.image` con archivo y opcional en la plantilla, y las 3 variantes de `hero` con y sin foto. Toca el
  esquema del brief (zona crítica): lleva revisión `security` propia. Rutas: `packages/cli/src/domain/{content,brief,
  business-data}.ts`, `templates/site/src/lib/{site,photos}.ts`, `templates/site/src/sections/hero/` · cierra: AC-10
  (FR-006, FR-007) · nivel: máximo (revisión) · verifica: `test/brief-image.test.mjs`, `test/content.test.ts`,
  `test/brief.integration.test.ts` y el e2e de T011
  · **hecha** (2026-12-30, `5b21746` y `24a2c4d`). `security` (máximo) sobre `3e648cb..5b21746`: **Veredicto: aprobado**,
  sin Críticos, Altos ni Medios, y 6 Bajos.
  - **Corregidos:** ningún test fijaba los metadatos ni el peso de la portada; el aviso "No cover" no salía con una
    portada propuesta y sin confirmar.
  - **Abiertos:** la foto de ejemplo entra si alguien edita el brief a mano (`brief --check` lo detecta: exigirlo en
    `verify`, E5). Anteriores a este cambio: una foto retirada que Windows no deja borrar se publica hasta volver a armar
    el brief; no se exige `source` igual al archivo de la foto; la copia en el repo del sitio conserva el EXIF y el GPS
    del original (no llega a `dist/`).
- [x] T012 [US4] Skill `construccion` (`/construccion <slug>`).
  - **Flujo:** lanza el `client-reader` para el contenido, propone el ajuste de variantes con motivo y le pregunta a
    Harvi solo lo que falta.
  - **`client-reader`:** también mira las fotos y sigue siendo de solo lectura (Read, Grep, Glob).
  - **Garantías del agente:** el testimonio sale del material y separa nombre y apellido (#113, #114); lo que falta
    queda como faltante.
  - **Proyección:** `node tools/project.mjs claude`.

  Rutas: `.agents/skills/construccion/SKILL.md`, `.agents/roles/client-reader.md` · cierra: AC-11 (el flujo que se
  recorre; FR-001 opción C, FR-010) · nivel: estándar · est: 50k · 1 h · verifica:
  `node tools/project.mjs claude --check`
  · **hecha** (2026-12-30). El `client-reader` recibe uno de dos pedidos, el negocio o el contenido, y elige las fotos por
  número, portada incluida. El flujo con un modelo real se prueba en T013.
- [x] T013 [US4] AC-11 manual, según `quickstart.md` §4: Harvi abre los tres sitios a 360 y 1280 px y anota el
  consumo de tokens de la sesión por sitio (tope de 450k; un ajuste, como mucho 60k). Ruta: developer · cierra: AC-11
  (SC-003) · nivel: — · est: 30 min de Harvi · verifica: manual. Tres sitios que se ven distintos, con el conteo pegado
  en el registro
  · **hecho** (2026-12-30). Los tres clientes, ya relevados, están en `%TEMP%\specmate-t013` (`iniciar.ps1` abre Claude
  Code con `specmate` en el PATH; es una carpeta temporal).
  - `restaurante-demo`: **hecho** por `/construccion`, con los 8 controles en verde a la primera. Sin conteo de tokens de
    la sesión (venía cargada); el `client-reader` usó 53k. El developer lo aprobó **en lo funcional**; lo estético va en US-27 (#125).
  - Corregido a partir de esa prueba (`a1e45a4`): las skills no recibían el slug (`$1` es el segundo argumento),
    descripciones de fotos vagas y una línea doble en `testimonials/Destacado`.
  - `taller-demo`: **hecho** por `/construccion`, con los 8 controles en verde a la primera. El developer lo aprobó **en lo
    funcional**; en lo estético "deja mucho que desear" (US-27, #125). Consumo: 158k tokens de contexto final (sesión 111k, `client-reader`
    46k) y US$ 1,45. No cuenta la relectura de caché (~1,7 M): el tope de ADR-0040 no aclara si entra.
  - Corregido: la skill mostraba el contenido con `--clients`, que `specmate content <slug>` rechaza.
  - Quedan para US-27 (#125): a 360 px `contact/Banda` parte el correo, y el menú no lleva a Servicios.
  - `ferreteria-demo`: **construido** por `/construccion` en una sesión limpia, con 7 de los 8 controles en verde. `deps` falló
    por dos avisos altos (`js-yaml` y `ws`) que vienen de las herramientas de control de la plantilla, no del contenido.
    Consumo según `/cost`: 156k tokens sin la lectura de caché (1,6 M) y US$ 1,41; `client-reader`, 51k.
    El developer lo aprobó **en lo funcional**; lo estético va en US-27 (#125).
  - Corregido: `js-yaml` y `ws` actualizados en el lockfile de `templates/site`. Llevado a los tres sitios, que se
    volvieron a construir y pasan los 8 controles cada uno.
  - **Se ven distintos entre sí:** confirmado por el developer (2026-12-30: "sí, son diferentes"). Portada, orden y paleta
    cambian en los tres; `about`, `hours` y `location` usan `Clasica` en todos.
  - **Límite:** `restaurante-demo` queda sin el conteo total de la sesión; los otros dos dieron 158k y 156k.

## Fase 6 · Cierre

- [x] T014 Verificación contra los AC y los gates (`qa`, una sola corrida completa):
  - `npm test` entero, `npm run build`, `npm run lint`, `npm audit --omit=dev` y la proyección al día;
  - 100 % de ramas en `composition.ts`, `content.ts` y `brief.ts`;
  - los 4 controles sobre la a medida de prueba;
  - un veredicto por cada AC del 1 al 10, y AC-11 con la salida de T013 o reportado como pendiente.

  Ruta: `qa` · cierra: AC-1 a AC-10 · nivel: estándar · est: 80k · 1 h · verifica: `Veredicto: aprobado` en el reporte
  · **hecha** (2026-12-30): `Veredicto: aprobado` en el recontrol. En la primera pasada `qa` pidió cambios, con tres bloqueantes, ya corregidos. PR 4 mergeado como #126 (`fad0995`):
  - **AC-9:** una sección a medida que rompe una regla de estilo no rompía el build. Ahora `sections-plugin.mjs` lo frena
    nombrando archivo y línea (rojo 2, verde 80/80 en `sections-*`), y la skill corre además `verify:section`.
  - **Cobertura:** nadie medía `brief.ts`. Umbral del 100 % y `brief.test.ts` (8 tests); sale una rama imposible.
  - **Lo que su guardia no le deja correr**, corrido por el lead: cobertura, exit 0; e2e, 6/6 en 698 s.
  - **Suite completa:** herramientas 152; CLI 1029 y 2 skip; plantilla 1152 y 2 skip. `brief.test.ts` entró después: CLI
    1037 y 2 skip.
  - **Aviso abierto (AC-5):** `{given: "Marta Gómez"}` se acepta con un aviso, por diseño (#114); la spec dice que se rechaza.
