---
estado: hecha
ticket: https://github.com/amiretti/SpecMate/issues/103
estimacion: ~600k tok · ~3 sesiones · ~1.800 líneas
tests: node --test · `npm test` en templates/site (focal: `node --test test/<archivo>.test.mjs`); por variante: `npm run verify:section -- <tipo>/<Variante>`; controles: `npm run controls`
entrega: ask-on-risk
---

# US-23 · Variantes de las secciones con datos existentes

Rama `103-variantes-secciones`. Depende de US-20 (#100) y US-21 (#101), cerradas. La spec
014 (D1) le deja a esta historia la migración de las secciones de `index.astro` a
variantes.

## Specs

- **S1** — "Tres variantes de cada tipo: portada, sobre nosotros, servicios, horarios,
  ubicación, contacto y preguntas frecuentes."
  - AC: existen tres archivos en `src/sections/<tipo>/` para `hero`, `about`, `services`,
    `hours`, `location`, `contact` y `faq`, y se distinguen a la vista (otra disposición,
    no solo otro color) · verifica: test que cuenta las variantes por tipo + revisión
    manual de las 21.
- **S2** — "Cada variante pasa la verificación individual de US-20 y no usa colores ni
  tamaños sueltos."
  - AC: `npm run verify:section -- <tipo>/<Variante>` en verde para las 21 (reglas,
    `a11y`, `behavior`, `html` y `weight` ≤ 30 KB) · verifica: salida de los 21 comandos en
    el Registro.
  - AC: `sectionFindings(src/sections)` sin hallazgos · verifica: `sections-rules` (ya
    existe).
- **S3** — "Una variante solo muestra datos confirmados del brief; la ubicación y 'cómo
  llegar' solo con dirección confirmada (ADR-0035)."
  - AC: cada variante, construida con un brief al que le falta su dato, no deja sección,
    título ni enlace; un dato sin `confirmedBy` no aparece · verifica: test por tipo sobre
    los fixtures (`small`, `content` y el de verificación).
  - AC: ninguna variante de `location` muestra la dirección ni "Cómo llegar" sin dirección
    confirmada. Con zona de atención y sin dirección, la sección se titula "Zona de
    atención" (no "Ubicación") y muestra solo la zona, y el header la enlaza con ese mismo
    nombre (decisión L6, por ADR-0035) · verifica: test sobre las variantes `area` y
    `online`.
- **S4** — (decisión de la spec 014 D1) **Migración:** `index.astro` deja de escribir las
  secciones a mano y renderiza solo la composición. Sin `SITE_COMPOSITION` usa una
  composición por defecto con la variante `Clasica` de cada tipo, que es el markup de hoy
  migrado.
  - AC: con la composición por defecto, las 3 variantes de ejemplo y los fixtures dan el
    mismo contenido visible y los mismos datos estructurados que antes de la migración,
    salvo lo que cambia S5 · verifica: diferencial contra una copia de `main` en `eaa8e0e`
    (texto visible, ids, enlaces y JSON-LD).
  - AC: los ids los fija el tipo, no la variante: `titulo` (portada), `nosotros`,
    `horarios`, `ubicacion`, `contacto`, `preguntas`, y en servicios el `id` de cada
    sección libre; los enlaces del header siguen llegando · verifica: test +
    `check:behavior`.
  - AC: una composición con dos variantes del mismo tipo rompe el build nombrando el tipo
    (dos variantes repetirían los ids) · verifica: test de `parseComposition` (cierra ese
    punto de #107).
- **S5** — (supuesto, a confirmar en el gate) **Horarios y ubicación se separan.** Hoy
  `locationSection` arma una sola sección: "Horarios" si hay horarios (con la dirección
  adentro) o "Ubicación" si no los hay. Al ser dos tipos, `hours` muestra los horarios
  (`horarios`) y `location` la dirección, "Cómo llegar" y la zona (`ubicacion`). El header
  enlaza a cada sección que exista.
  - AC: con horarios y dirección hay dos secciones y dos enlaces; con solo uno de los dos,
    una sola sección y un solo enlace · verifica: test sobre `address`, `area`, `online` y
    `small`.
- **S6** — (supuesto, a confirmar en el gate) **"Servicios" son las secciones libres del
  brief** (`brief.sections`: texto o lista). El brief no tiene un campo de servicios, y
  sumarlo es trabajo de US-22. Una variante de `services` renderiza cada sección libre con
  su título y su id, en el orden del brief; sin secciones libres no renderiza nada.
  - AC: las secciones libres confirmadas aparecen en orden, escapadas, con su id; una sin
    `confirmedBy` no aparece · verifica: test sobre `content` (reutiliza
    `brief-render` AC-7).

## Fuera de alcance

- Variantes de equipo, galería, precios y testimonios (US-24) y los campos del brief para
  ellas (US-22).
- Elegir la composición por rubro u objetivo, y la sección a medida (US-25).
- Un campo `services` en el brief.
- Header y footer: ya son variantes (US-21).
- `verify:section` para header y footer (#110).

## Tareas

- [x] T1 · S4, S5, S6 · migración: la variante `Clasica` de cada tipo, la composición por defecto, `index.astro` solo compone, ids por tipo, separación de horarios y ubicación, `parseComposition` rechaza un tipo repetido y un fixture de verificación con todos los datos · ruta: inline · nivel: — · commit: c0561e0
- [x] T2 · S1, S2, S3 · dos variantes más de `hero` y `about` · ruta: `frontend` (escritores en paralelo con T3-T5) · nivel: estándar · commit: d29d69a
- [x] T3 · S1, S2, S3, S6 · dos variantes más de `services` y `faq` · ruta: `frontend` · nivel: estándar · commit: 2507400
- [x] T4 · S1, S2, S3, S5 · dos variantes más de `hours` y `location` · ruta: `frontend` · nivel: estándar · commit: 9ff2443
- [x] T5 · S1, S2, S3 · dos variantes más de `contact` · ruta: `frontend` · nivel: estándar · commit: aa01211
- [x] T6 · S1-S6 · verificación: suite completa, controles sobre las 3 variantes, los 21 `verify:section` y revisión `security` del renderizado de datos del brief (zona crítica: escape de contenido) · ruta: `qa` + `security` · nivel: estándar · commit: — (sin cambios)

## Registro

- **L1** — "Ok, vamos con la US-23" (ticket #103, texto en S1-S3).
- L2 — 2026-12-04 Mapa: `index.astro` escribe a mano portada, nosotros, secciones libres,
  horarios+ubicación, contacto y FAQ, y al final `<Sections/>`. Una variante de un tipo ya
  presente duplicaría la sección y sus ids (`RESERVED_IDS` en `src/lib/site.ts`). La spec
  014 D1 fija que esta historia hace la migración. El brief no tiene campo de servicios.
  `test/fixtures/sites/section.mjs` solo trae nombre, tagline, about y email: hoy
  `verify:section` no puede ejercitar servicios, horarios, ubicación ni FAQ.
- L3 — 2026-12-04 Ruta grande (lo fija el ticket). Delegación: T2-T5 son escritores en
  paralelo (unidades independientes, cada una en sus carpetas `src/sections/<tipo>/` y sus
  tests, con varios minutos de trabajo); arrancan después de T1, porque dependen de la
  composición por defecto y del fixture. `qa` no puede correr `verify:section` ni
  `controls` (`tools/guard-bash.mjs`, #110): o se resuelve #110 antes de T6, o los corre el
  lead y `qa` verifica con `npm test`.
- L4 — 2026-12-04 "ahora sí, aprobado". Documento aprobado con los supuestos S5 y S6.
- L5 — 2026-12-04 Contradicción: ADR-0035 dice "El botón 'Cómo llegar' y la sección de
  ubicación van solo con una dirección confirmada", pero el código, desde US-11, y la S3
  aprobada muestran "Ubicación" con solo la zona de atención. Se consultó al developer.
- L6 — 2026-12-04 Developer: "sí, dale" a la recomendación: sin dirección, la sección se
  titula "Zona de atención" y muestra solo la zona, sin dirección, mapa ni "Cómo llegar".
  Se reescribe el AC de ubicación de S3.
- L7 — 2026-12-04 T1: ROJO `sections-default.test.mjs` (falta `DEFAULT_COMPOSITION`; después
  el caso "Zona de atención") → VERDE 14/14. Siete variantes `Clasica`, `index.astro` solo
  compone, `SECTION_IDS`, `hasSection`, `navLinks` y `locationTitle` en
  `src/lib/sections.ts`. `parseComposition` rechaza un tipo repetido. Se quitó
  `locationSection`. El fixture de verificación trae datos para todos los tipos. El contrato
  de una variante quedó en `src/sections/README.md`. Diferencial contra `eaa8e0e` (14
  páginas): JSON-LD idéntico en todas; `online` y `small` idénticas; en el resto solo se
  agrega "Ubicación" (título y dos enlaces del header) y la dirección pasa a esa sección
  (S5). Tres tests de US-20 se reescribieron porque S4 cambia la regla: usaban un tipo
  repetido o esperaban una composición vacía por defecto. Suite de la plantilla
  833/834, 1 saltado, 636 s; `controls` con los 7 OK sobre las 3 variantes (Lighthouse
  100/100/100/100); los 7 `verify:section` de `Clasica` dieron 4/4; `astro check` y Biome
  limpios. Risk: none. La composición por defecto y el rechazo de un tipo repetido son
  cambios pedidos (S4), no rupturas: `verify:section` sigue igual para lo que ya aceptaba.
  Revisión nativa: `medium`, `review_due: false` (`under_budget`, 853 líneas).
- L8 — 2026-12-04 T2-T5: los escritores `frontend` (estándar) corrieron en paralelo en el
  mismo árbol, con superficies disjuntas, y ninguno salió de la suya (14 archivos nuevos,
  ~1.000 líneas). Cada uno reportó `verify:section` 4/4 en sus variantes y el contrato en
  verde: T2 12/12, T3 18/18, T4 21/21, T5 6/6. Antes de lanzarlos, el lead sumó
  `test/sections-variants.test.mjs` (contrato de S3, S4 y S6 sobre 4 briefs, en una copia
  fuera del árbol); el control positivo fue romper `location/Clasica`, y el test lo detectó.
- L9 — 2026-12-04 Costura (lead): T5 repetía la lógica de rótulos de contacto en cada
  variante. Pasó a `contactLabel` y `CHANNEL_NAMES` en `src/lib/contact.ts`, que también
  usa el footer. Test de S1 (tres variantes por tipo, `0e9cb25`). Lo que se corrió:
  suite de la plantilla 891/892 (1 saltado, 0 fallos, 469 s); `controls` con los 7 OK
  sobre address, area y online (Lighthouse 100/100/100/100); `verify:section` 4/4 en las
  21 variantes (225 s); `astro check` 0 errores y Biome limpio. El chequeo propio del lead
  sobre `location/Panel` y `contact/Filas` coincide con lo reportado. Pendiente de S1: la
  revisión visual manual de las 21.
- L10 — 2026-12-04 T6. `qa` (estándar) aprobó: `npm test --prefix templates/site` dio
  892 tests, 891 pasan, 1 saltado (ya estaba antes), 670 s. S3, S4, S5, S6 y L6 pasan,
  con evidencia en tests y file:line. S1 queda parcial: falta la revisión visual manual.
  S2 no lo verificó `qa`: los 21 `verify:section` y `controls` son lo reportado por el
  lead en L9, porque el guard los bloquea (#110). Sin huecos bloqueantes: no hay saltos de
  encabezado ni ids repetidos entre tipos, y el refactor de `contactLabel` es equivalente.
  `security` (estándar) aprobó sin bloqueantes, altos ni medios. Revisó el escape (sin
  `set:html`; los ids libres los valida `SECTION_ID`), los `href` (solo `contactLinks`, `rel`
  correcto), que no haya nada inline ni orígenes nuevos (sobre el fuente), ADR-0035 y la
  composición (sin traversal). Bajos para seguimiento: `loadComposition` lee la ruta de
  `SITE_COMPOSITION` sin acotarla (entrada del operador, ya así en `eaa8e0e`) y `mapsUrl`
  acepta cualquier https (ya existía). Informativo: `hasSection` da `false` para los tipos
  de US-24, así que falla cerrado.
- L11 — 2026-12-04 Cierre. PR #111 mergeado (`9090fdc`), con el mismo árbol que `964ba87`.
  `npm test` sobre `main`: herramientas 83/83, CLI 783/785 (2 saltados), plantilla 891/892
  (1 saltado), 0 fallos, 805 s. #103 cerrado y en "Lista"; épica #22 tildada. Pendientes
  en #112. No destraba ninguna historia por sí sola: US-25 (#105) espera además a US-24
  (#104), que depende de US-22 (#102, libre).
