# Plan de implementación: US-22, equipo, galería, precios y testimonios en el brief

**Rama**: `102-brief-secciones-nuevas` | **Fecha**: 2026-12-07 | **Spec**: [spec.md](./spec.md) (aprobada 2026-12-07) | **Plan**: aprobado (2026-12-07, developer: "sí, aprobado")
**Artefactos**: este plan · [data-model.md](./data-model.md) (forma de los campos nuevos, `image`, topes) ·
[quickstart.md](./quickstart.md) (zona crítica). Sin `research.md`: no hay librería ni enfoque que elegir (`sharp` ya
está y el logo es el precedente). Sin `contracts/`: la interfaz es el esquema del brief, y está en `data-model.md`.

## Resumen

`parseRelevamiento` suma cuatro listas opcionales (`team`, `gallery`, `prices`, `testimonials`) con el patrón de
`faq`/`credentials`: forma validada siempre, publicado solo si está confirmado. Las fotos siguen la garantía del logo
en una carpeta propia (`src/assets/photos/`), procesadas con `sharp` a AVIF y WebP sin el original ni sus metadatos.
Todo texto publicable pasa a tener tope, contado en grafemas; superarlo rompe el build (D3). `image.alt` pasa a ser un
dato confirmado y obligatorio (D1); `exampleNotice` queda como texto de la plantilla con tope (D2). Ninguna variante
nueva: US-24 las renderiza. Sin dependencias nuevas, sin red.

## Contexto técnico

`templates/site` (Astro 7 estático, `node:test`, Playwright) y `packages/cli` (TypeScript estricto, vitest, Clean
Architecture). Se reusa: `strict`, `text`, `list`, `confirmed`, `required` y `logoPath` de `src/lib/site.ts`
(generalizado a una carpeta y formatos por parámetro), el patrón de `src/lib/logo.ts` y `src/pages/brand/[file].ts`,
`buildSite`/`fixtureData`/`templateCopy` de los tests y las variantes de prueba de `test/fixtures/sections/`. En el
CLI: `buildBrief` y `provenance` (`domain/brief.ts`) y los topes de `domain/business-data.ts`. **Tokens (IX):** nada
nuevo en tiempo de ejecución del CLI ni de agentes.

## Constitution Check (pasa)

I ✅ sin dependencias nuevas · IV ✅ rojo primero, un test por regla y uno por campo publicable · V ✅ el texto del
cliente es dato: se escapa y se acota · VI ✅ forma inválida, ruta fuera de la carpeta o texto sobre el tope rompen el
build nombrando la ruta · VII ✅ sin red · IX ✅ · XI ✅ todo lo publicado lleva `source` y `confirmedBy`, ahora también
`image.alt` · XII ✅ fixtures y ejemplos inventados. **Zona crítica (§5): sí**, esquema del brief (100 % de ramas +
test por campo publicable; revisión `security`). **Bloqueos (§7):** ninguno aplica. **RFC: no** (la carpeta y la ruta
de fotos repiten el precedente del logo; JSON-LD sin cambios).

## Decisiones (para el gate)

1. **Topes en grafemas** (`Intl.Segmenter`), sobre el texto ya recortado: "ñ", "á" y un emoji compuesto cuentan uno.
   Error: `relevamiento: "brief.team[0].bio" has 401 characters (max 400)`. La tabla vive en `site.ts`
   (`TEXT_LIMITS`, exportada) y es la única fuente.
2. **Textos que la spec no listó** (FR-007 dice "todo texto publicable"): etiqueta de horario 60, zona 80, calle 120,
   localidad 80, provincia 80, código postal 20, país 60, `display` de teléfono 30, `logo.alt` 160. Ver `data-model.md`.
3. **Autor de un testimonio, separado en dos campos**: `author: { given, family? }`. El sitio recibe solo
   `"<given> <inicial>."` (primer grafema de `family`, en mayúscula); el apellido completo nunca sale de
   `parseRelevamiento`, así que ninguna variante puede publicarlo (AC-10). Sin `family`, se publica `given`.
4. **Guarda contra reseñas de plataformas** (FR-006): un testimonio cuyo `source` nombra Google, Maps u otra
   plataforma de reseñas (`google`, `maps`, `tripadvisor`, `facebook.com/.../reviews`) rompe el build. Es una red
   barata; la procedencia real la garantizan los agentes de US-25.
5. **Fotos**: solo PNG, JPEG o WebP directamente en `src/assets/photos/` (sin SVG: es una foto). Integrante a 480 px
   de ancho y galería a 1600 px como máximo, sin agrandar. Nombre publicado `photo.<hash>.<ext>` en `/photos/`: el
   nombre del archivo del cliente no llega a `dist/`. `sharp` descarta EXIF (GPS incluido) por defecto y un test lo
   fija. Un mismo archivo usado dos veces se publica una vez por tamaño.
6. **Ni JSON-LD ni variantes en esta historia.** Los testimonios propios como `Review` de `LocalBusiness` no son
   elegibles para resultados enriquecidos y pueden leerse como spam; si alguna vez entran, lo decide US-24 o una ADR.
   La disponibilidad de los datos se prueba con una variante de prueba en `test/fixtures/sections/` (entra solo a la
   copia temporal), sin tocar `SECTION_TYPES`.
7. **El CLI**: `buildBrief` escribe `image` con `source` y `confirmedBy` del campo `imageAlt`; los topes del CLI
   (`imageAlt` hoy 280) se alinean a los de la plantilla, y un test del CLI compara ambas tablas (como
   `section-types.test.ts`).

## Estructura

| Archivo | Cambio |
|---|---|
| `templates/site/src/lib/site.ts` | Topes, `image` con procedencia, las 4 listas, `assetPath` generalizado, autor publicado |
| `templates/site/src/lib/photos.ts`, `src/pages/photos/[file].ts` | Proceso y publicación de las fotos confirmadas |
| `templates/site/src/data/examples/*.relevamiento.json`, `test/fixtures/sites/*.mjs` | `image` con `source`/`confirmedBy`; un fixture nuevo con las 4 listas |
| `templates/site/test/fixtures/sections/`, `test/brief-*.test.mjs` | Variante de prueba y tests nuevos |
| `templates/site/AGENTS.md`, `src/sections/README.md` | Campos nuevos, fotos, topes, `exampleNotice` fuera de XI |
| `packages/cli/src/domain/{brief,business-data}.ts`, sus tests, `AGENTS.md` | `image` con procedencia, topes alineados |

## Orden test-first y unidades

| # | Unidad | Rojo primero | Cubre |
|---|---|---|---|
| U1 | Topes | Cada tope de la tabla: en el tope pasa, uno más falla con ruta y tope; grafemas, no bytes; los 3 ejemplos y fixtures siguen construyendo; topes del CLI ≤ plantilla | FR-007 · AC-7, AC-8 · D3 |
| U2 | `image.alt` | Sin `confirmedBy` o sin `source` falla nombrando `brief.image.alt`; confirmado se publica igual que hoy; `specmate brief` escribe la procedencia; `exampleNotice` con tope | FR-009 · AC-9 · D1, D2 |
| U3 | Equipo, precios y testimonios (texto) | Confirmado disponible, sin confirmar fuera de HTML y JSON-LD; sin `source`, clave de más o atributo faltante falla por campo; escape; autor "Marta G."; guarda de Google | FR-001 a FR-003, FR-005, FR-006, FR-008, FR-010 · AC-1, AC-2, AC-5, AC-10 |
| U4 | Fotos | Fuera de la carpeta, `..`, absoluta, symlink afuera o formato no admitido falla; en `dist/` solo la versión procesada, sin original, sin EXIF y sin el nombre del cliente; repetida se publica una vez | FR-004 · AC-3, AC-4 |
| U5 | Diferencial y docs | HTML y JSON-LD de los 3 ejemplos idénticos a la base (la procedencia de `image.alt` no cambia lo publicado); AGENTS y README | FR-003 · AC-6 |

Por cada comando que se toca (`specmate brief`, `specmate data set imageAlt`) un test fija su comportamiento anterior.
El diferencial de U5 compara `dist/` de la base (`git worktree` en `mktemp -d`) contra el de la rama.

**Quién escribe:** el lead, inline y en orden (las 4 unidades comparten `site.ts`; no hay escritores en paralelo).
U1 y U2 van en **commits propios** (zona crítica; U2 cambia un contrato que consume el CLI). Al final, **`security`**
a nivel `máximo` como verificador independiente sobre toda la rama, y la suite entera (`npm test`, ~8-9 min) una vez.

**Entrega:** ~1.300 líneas previstas, más de 400 → `ask-on-risk`: antes del PR te pregunto cadena o uno solo.
**Estimación:** M · ~400k tok · ~2-3 sesiones (se mantiene).

## Riesgos abiertos

- **Un ejemplo o fixture de hoy supera un tope nuevo**: U1 lo detecta; se acorta el texto inventado, nunca se sube el
  tope para que entre.
- **Repos de clientes ya creados** siguen con su `site.ts` viejo (la plantilla se copia); el cambio de `image` aplica a
  sitios nuevos y a `specmate brief`, que ya escribe la procedencia.
- **Fotos publicadas sin sección que las muestre** hasta US-24: se publican solo las confirmadas; se declara en
  `AGENTS.md`.
