---
estado: hecha
ticket: https://github.com/amiretti/SpecMate/issues/101 (cierra #61)
estimacion: ~250k tok · ~2 sesiones
tests: node --test · `npm test` en templates/site (focal: `node --test test/<archivo>.test.mjs`); controles: `npm run check:all`
entrega: ask-on-risk
---

# US-21 · Estilo base vendible

Rama `101-estilo-base`. Depende de US-20 (#100, cerrada). E4 entrega los componentes de
header y footer; E3 elige cuál usa cada opción (ADR-0040 punto 3).

## Specs

- **S1** — "Header fijo con el logo (versión clara u oscura según el fondo) y una
  navegación sin subrayado, accesible por teclado (#61)." De #61: "links del header
  subrayados; header no fijo".
  - AC: el `<header>` queda pegado arriba al hacer scroll (`position: sticky`), los
    enlaces de la nav no tienen subrayado en reposo y sí un foco visible, y toda la nav
    se recorre con Tab · verifica: test sobre `dist/` + `check:behavior` y `check:a11y`
    a 360, 768 y 1280 px.
  - AC: el logo usa la variante clara u oscura según el fondo del header (hoy:
    `prefers-color-scheme`, `Logo.astro`); sin logo, el nombre solo · verifica: test.
  - AC: a 360 px la nav entra sin desbordar y sin JavaScript (supuesto: `<details>` /
    `<summary>` para el menú móvil, a confirmar en el gate) · verifica: `check:behavior`.
- **S2** — "Footer cuidado con nombre, contacto y credenciales." De #61: "footer pobre".
  - AC: el `<footer>` muestra el nombre, los contactos confirmados del brief (teléfono,
    WhatsApp, email) como enlaces y las credenciales; un dato ausente no deja hueco ni
    rótulo vacío · verifica: test por campo, con y sin cada dato.
  - AC: los enlaces de contacto salen del mismo helper que usa la sección de contacto
    (sin construir `href` nuevos desde el brief) · verifica: test + lectura del diff.
- **S3** — "Movimiento solo en CSS, apagado con `prefers-reduced-motion`, sin estilos ni
  scripts en línea (ADR-0030)." De #61: "movimiento en CSS (keyframes, scroll-driven
  animations) y respetando `prefers-reduced-motion`".
  - AC: toda regla con `animation` o `transition` vive dentro de
    `@media (prefers-reduced-motion: no-preference)` · verifica: test sobre el CSS de
    `dist/`.
  - AC: `dist/` sigue sin `<script>`, `<style>` ni `on*=` inline ·
    verifica: `test/no-inline-code.test.mjs`.
- **S4** — "Los 7 controles `check:*` y Lighthouse siguen en verde sobre las variantes de
  ejemplo."
  - AC: `check:behavior`, `a11y`, `lighthouse`, `html`, `links`, `secrets` y `origins` en
    verde sobre `address`, `area` y `online`; Lighthouse móvil: rendimiento ≥ 90, resto
    ≥ 95 · verifica: `npm run check:all` + `npm test` completo.
- **S5** — (propuesta, a decidir en el gate) Header y footer como **variantes en un slot
  propio**, `src/chrome/header/<Variante>.astro` y `src/chrome/footer/<Variante>.astro`,
  con las mismas reglas que una variante de sección (solo tokens, estilos acotados, sin
  `style=`, `is:global` ni `<link>`). `Base.astro` renderiza una variante por defecto
  hasta que E3 la elija desde el archivo de opción. No son tipos de sección:
  `SECTION_TYPES` es el contrato del relevamiento.
  - AC: las reglas de `test/lib/section-rules.mjs` corren también sobre `src/chrome/`;
    una variante de chrome con un literal o un `style=` falla nombrando el archivo ·
    verifica: test con mutación.

## Fuera de alcance

- El archivo de opción y la elección de header/footer por opción (E3).
- Una segunda variante de header o footer: esta historia entrega una de cada una.
- Rehacer `index.astro` como composición de secciones.
- Datos nuevos del brief (US-22). Si un ejemplo no trae credenciales, se usa el fixture.
- Logo según el fondo real del header cuando el header tenga un fondo distinto al del
  esquema (queda para la variante que lo necesite).

## Tareas

- [x] T1 · S5 · slot `src/chrome/` + reglas de variante extendidas a chrome · ruta: inline · nivel: — · commit: 7f7ac57
- [x] T2 · S1, S3 · variante de header fija (logo, nav sin subrayado, menú móvil sin JS, foco) y movimiento base en `global.css` bajo `no-preference` · ruta: inline · nivel: — · commit: 589d15b
- [x] T3 · S2 · variante de footer (nombre, contacto con el helper existente, credenciales) · ruta: inline · nivel: — · commit: 0fa679c
- [x] T4 · S4 · `npm test` completo + `check:all` sobre las 3 variantes · ruta: `qa` (verificador independiente: el entregable son números) · nivel: estándar · commit: d0ad17a (corrección)

## Registro

- **L1** — "arranquemos con la US-021" (ticket #101, texto en S1-S4).
- L2 — 2026-12-04 Mapa: header y footer ya existen inline en `Base.astro:51-69`; el
  header no es fijo; el footer no muestra contacto; `global.css` ya apaga `animation`,
  `transition` y `scroll-behavior` bajo `reduce`, sin animaciones todavía; `Logo.astro`
  ya resuelve claro/oscuro por `prefers-color-scheme`; `section-rules` y
  `verify:section` solo cubren `src/sections/`.
- L3 — 2026-12-04 Ruta grande (el ticket lo fija; dos sesiones y una decisión de producto
  sobre header/footer). Sin revisión `security`: no se toca CSP ni `_headers`, y el footer
  reutiliza el helper de enlaces de contacto (S2), sin superficie nueva de escape.
- L4 — 2026-12-04 "sí, aprobado, arrancá con T1". Documento aprobado con S5 y el supuesto
  `<details>`/`<summary>` de S1.
- L5 — 2026-12-04 T1: ROJO `chrome-rules.test.mjs` ("does not provide an export named
  'chromeFindings'") → VERDE 9/9; `sections-rules` 14/14 sin cambios; consistency,
  css-literals, no-placeholder y sections 65/65; `astro check` 0 errores; Biome limpio.
  `verify:section` todavía no acepta header/footer (S5 no lo pide; se revisa en T2 si
  hace falta para verificar la variante sola).
- L6 — 2026-12-04 Revisión nativa sobre `b92efdf..414be05`: riesgo `medium`,
  `review_due: false` (`under_budget`, 211 líneas). Queda pendiente en el tramo hasta que
  un commit siguiente llegue al presupuesto.
- L7 — 2026-12-04 T2: ROJO `chrome-header.test.mjs` 11/13 (pasaban el control del
  parser y el logo, previo) → VERDE 13/13. Variante `header/Sticky`; `Base.astro` la usa.
  Hallazgo: el minificador fusiona `animation-timeline` en el shorthand
  (`animation:linear both rise view()`) y Chromium lo descarta; se escribe en longhands
  (anotado en `templates/site/AGENTS.md`). Relacionados 314/314; `check:a11y`,
  `behavior` y `html` OK sobre `dist`; Lighthouse 100/100/100/100; `astro check` y
  Biome limpios. Suite completa y las 3 variantes: T4.
- L8 — 2026-12-04 Revisión nativa sobre `b92efdf..f5a94ed`: `medium`, `review_due: false`
  (`under_budget`, 614 líneas). El tramo sigue abierto.
- L9 — 2026-12-04 T3: ROJO `chrome-footer.test.mjs` 6/13 ("at least one contact link") →
  VERDE 13/13. Variante `footer/Full`; `Base.astro` la usa. Desvío: S2 suponía un helper
  de enlaces de contacto que no existía (los `href` se armaban en `index.astro`); se
  extrajo `contactLinks` (`src/lib/contact.ts`) y lo usan la sección y el footer.
  Diferencial: el `<main>` de los 7 builds es byte a byte igual al previo. Tres tests de
  `brief-render` contaban enlaces en toda la página; ahora cuentan `href` distintos (la
  regla "solo el canal confirmado" se mantiene). Relacionados 380/380; `check:a11y`,
  `behavior`, `html`, `links` y `lighthouse` OK sobre `dist`; `astro check` y Biome
  limpios.
- L10 — 2026-12-04 Revisión nativa sobre `b92efdf..be8f4b0`: `medium`, `review_due: false`
  (`under_budget`, 884 líneas). El tramo sigue abierto.
- L11 — 2026-12-04 T4 (`qa`, estándar): cambios pedidos. `npm test` desde la raíz:
  plantilla 817 tests, 810 pass, 6 fail, 1 skip, 609 s. Los 6 son
  `seo-files.test.mjs:127` ("404.html has the site frame, a link home, noindex and no
  JSON-LD nor contact data"): el footer de T3 llevaba `tel:`/`mailto:` a la 404. Lo causó
  T3: L9 corrió tests relacionados y no la suite completa. `qa` no pudo correr
  `controls`, `check:deps`, `astro check` ni Biome de la plantilla, porque
  `tools/guard-bash.mjs` los bloquea.
- L12 — 2026-12-04 Corrección (una tanda): `footer/Full` acepta `withContact`, y
  `Base.astro` pasa `withContact={!noindex}`. La 404 conserva el nombre y las credenciales,
  pero no el contacto (spec 005 FR-007). Test nuevo en `chrome-footer` para la 404 de las 3
  variantes (ROJO 3 + 6 de `seo-files` → VERDE 53/53). Commit `d0ad17a`. La suite completa,
  `controls` y `check:deps` de la plantilla los corre el lead, porque el guard bloquea a `qa`.
- L13 — 2026-12-04 Recheck tras la corrección, sobre `a796c8a`, en `templates/site`:
  `npm test` 820 tests, 819 pass, 0 fail, 1 skip, 608 s. `npm run controls`, en 194 s,
  dio los 7 en OK sobre address, area y online: behavior 100 % a 360/768/1280; a11y 0
  serious/critical; Lighthouse 100/100/100/100 (mediana de 3); html 0 errores; links 0
  rotos; secrets 0; origins 0 fuera de la lista, claro y oscuro. `check:deps` 0 high o
  critical. `astro check` 0 errores; Biome limpio. S1-S5 verificadas.
- L14 — 2026-12-04 Cierre. PR #109 mergeado (`1ab9115`), con el mismo árbol que `fff1b93`.
  `npm test` sobre `main`: herramientas 83/83, CLI 783/785 (2 saltados), plantilla 819/820
  (1 saltado), 0 fallos, 613 s. #101 y #61 cerrados y en "Lista"; épica #22 tildada.
  Pendientes en #110. Se destraba US-23 (#103).
