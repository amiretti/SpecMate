---
estado: aprobada
ticket: https://github.com/amiretti/SpecMate/issues/104
estimacion: ~600k tok · ~3 sesiones · ~1.800 líneas
tests: node --test · `npm test` en templates/site (focal: `node --test test/<archivo>.test.mjs`); por variante: `npm run verify:section -- <tipo>/<Variante>`; controles: `npm run controls`
entrega: ask-on-risk
---

# US-24 · Variantes de equipo, galería, precios y testimonios

Rama `104-variantes-secciones-nuevas`. Depende de US-20 (#100) y US-22 (#102), cerradas.
Suma el aviso de #112 ("US-24 tiene que sumar sus tipos a `hasSection`").

## Specs

- **S1** — "Tres variantes de cada tipo: equipo, galería, precios y testimonios."
  - AC: existen tres archivos en `src/sections/<tipo>/` para `team`, `gallery`, `prices` y
    `testimonials`, y se distinguen a la vista (otra disposición, no solo otro color) ·
    verifica: test que cuenta las variantes por tipo (ya existe, se amplía a los 11 tipos)
    + revisión manual de las 12.
- **S2** — "Cada variante pasa la verificación individual de US-20, y la galería cumple el
  tope de peso y el `alt` de las imágenes (ADR-0030)."
  - AC: `npm run verify:section -- <tipo>/<Variante>` en verde para las 12 (reglas, `a11y`,
    `behavior`, `html` y `weight` ≤ 30 KB) · verifica: salida de los 12 comandos en el
    Registro.
  - AC: toda foto publicada (equipo y galería) pesa ≤ 250 KB en cada formato y se muestra
    en un `<picture>` con `alt` no vacío, `width` y `height`; nunca desde la ruta del
    archivo del cliente · verifica: test sobre `dist/` (como `dist-assets` hace con el
    logo).
- **S3** — "Sin datos confirmados, la sección no se muestra."
  - AC: cada variante, construida con un brief sin su dato o con su dato sin
    `confirmedBy`, no deja sección, título ni enlace en el header · verifica: test por
    tipo en `sections-variants`.
  - AC: un integrante de equipo sin foto confirmada aparece sin foto (la foto es
    opcional); el autor de un testimonio se ve solo como "Marta G." · verifica: test.
- **S4** — (del aviso de #112) **Los cuatro tipos entran al contrato de la biblioteca.**
  `hasSection` da verdadero con al menos un ítem confirmado; `SECTION_IDS` suma `equipo`,
  `galeria`, `precios` y `testimonios`; `navLinks` los enlaza como "Equipo", "Galería",
  "Precios" y "Testimonios" (supuesto, a confirmar en el gate); el fixture de verificación
  (`test/fixtures/sites/section.mjs`) trae datos y fotos inventadas para los cuatro.
  - AC: con datos, una sección y un enlace por tipo; sin datos, ninguno · verifica: test
    + `check:behavior`.
- **S5** — (supuesto, a confirmar en el gate) **Composición por defecto.**
  `DEFAULT_COMPOSITION` suma la variante `Clasica` de cada tipo nuevo, en este orden:
  portada, nosotros, equipo, servicios, precios, galería, testimonios, horarios,
  ubicación, contacto, preguntas frecuentes. Un sitio sin esos datos no cambia.
  - AC: las 3 variantes de ejemplo y los fixtures sin estos datos dan el mismo contenido
    visible y JSON-LD que antes · verifica: diferencial contra `main` en `f3ab6e0`.
- **S6** — (supuesto, a confirmar en el gate) **Una foto de galería que procesada supera
  250 KB** se vuelve a comprimir bajando la calidad por escalones, y solo si en el piso
  sigue arriba el build falla nombrando el archivo del relevamiento (como #116).
  - AC: una foto ruidosa de 1600 px sale ≤ 250 KB; una que no entra falla nombrando su
    archivo · verifica: test en `brief-photos`.

## Fuera de alcance

- Testimonios en el JSON-LD (`Review`): US-22 (plan, decisión 6) lo dejó afuera por
  riesgo de spam; queda así.
- Mostrar estas secciones en las 3 variantes de ejemplo (`src/data/examples/`).
- Elegir la composición por rubro u objetivo y la sección a medida (US-25).
- Los otros puntos de #112 (`SITE_COMPOSITION` sin acotar, hosts de `mapsUrl`), #113 y
  #114 (guardas de testimonios) y #110 (`verify:section` para el header y el footer).

## Tareas

- [ ] T1 · S2, S3, S4, S5, S6 · contrato: `hasSection`, `SECTION_IDS`, `navLinks`, `DEFAULT_COMPOSITION`, un componente de foto compartido (`<picture>` desde `photoVariant`), el tope de 250 KB, el fixture de verificación con datos y fotos inventadas, la variante `Clasica` de los 4 tipos y los tests de contrato · ruta: inline · nivel: — · commit: —
- [ ] T2 · S1, S2, S3 · dos variantes más de `team` · ruta: `frontend` (escritores en paralelo con T3-T5) · nivel: estándar · commit: —
- [ ] T3 · S1, S2, S3 · dos variantes más de `gallery` · ruta: `frontend` · nivel: estándar · commit: —
- [ ] T4 · S1, S2, S3 · dos variantes más de `prices` · ruta: `frontend` · nivel: estándar · commit: —
- [ ] T5 · S1, S2, S3 · dos variantes más de `testimonials` · ruta: `frontend` · nivel: estándar · commit: —
- [ ] T6 · S1-S6 · verificación: suite completa, controles, los 12 `verify:section` y revisión `security` (zona crítica: escape del contenido y publicación de fotos) · ruta: `qa` + `security` · nivel: estándar · commit: —

## Registro

- **L1** — "Ok, dale, vamos con 116 y despues con feature.md de US-24" (ticket #104, texto
  en S1-S3).
- L2 — 2026-12-11 Mapa: `hasSection` da `false` para los 4 tipos (falla cerrado) y no
  tienen id ni enlace en `src/lib/sections.ts`. El brief ya trae los datos (US-22):
  `team`, `gallery`, `prices` y `testimonials`, y `photoVariant` publica las fotos en
  AVIF y WebP, pero nada las muestra. `test/fixtures/sites/section.mjs` no trae datos de
  estos tipos, aunque `src/sections/README.md` dice que trae de todos. El tope de 250 KB
  por imagen de ADR-0030 hoy lo prueba `dist-assets` solo para el logo; `check:weight` no
  cuenta imágenes.
- L3 — 2026-12-11 Ruta grande (la fija el ticket). Delegación: T2-T5 son escritores en
  paralelo (una carpeta `src/sections/<tipo>/` y sus tests cada uno, varios minutos de
  trabajo); arrancan después de T1, porque dependen del contrato, del componente de foto y
  del fixture. Los que muestran fotos (T2 y T3) reutilizan el componente de T1.
- L4 — 2026-12-12 "sí, está aprobado feature.md". Documento aprobado con los supuestos S4,
  S5 y S6.
