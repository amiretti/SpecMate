---
estado: hecha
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
- **S7** — (L9) "la galería en http://localhost:4403/ tiene un scroll feo con una barrita
  abajo que rompe con la estética de la página. Debemos ser super pro en eso... todo lo
  que sea scroll quiero que tomemos a los mejores referentes, como lo son por ejemplo los
  de Apple." La Cinta pasa a **pin and scrub** ("secciòn fija y el scroll mueve lo de
  adentro").
  - AC: ninguna variante tiene un contenedor con scroll lateral, y toda animación queda
    dentro de `prefers-reduced-motion: no-preference` · verifica: reglas
    `horizontal scroll` y `motion` de `section-rules` (`sections-rules`).
  - AC: en `gallery/Cinta` la sección queda fija y el scroll vertical desliza la tira
    hasta su última foto; con movimiento reducido, sin soporte o con una sola foto es
    una grilla quieta · verifica: `verify:section` + medición en Chromium (Registro) +
    revisión visual del developer.

## Fuera de alcance

- Testimonios en el JSON-LD (`Review`): US-22 (plan, decisión 6) lo dejó afuera por
  riesgo de spam; queda así.
- Mostrar estas secciones en las 3 variantes de ejemplo (`src/data/examples/`).
- Elegir la composición por rubro u objetivo y la sección a medida (US-25).
- Los otros puntos de #112 (`SITE_COMPOSITION` sin acotar, hosts de `mapsUrl`), #113 y
  #114 (guardas de testimonios) y #110 (`verify:section` para el header y el footer).

## Tareas

- [x] T1 · S2, S3, S4, S5, S6 · contrato: `hasSection`, `SECTION_IDS`, `navLinks`, `DEFAULT_COMPOSITION`, `photoImage` para el `<picture>` (L5), el tope de 250 KB, el fixture de verificación con datos y fotos inventadas, la variante `Clasica` de los 4 tipos y los tests de contrato · ruta: inline · nivel: — · commit: e873916
- [x] T2 · S1, S2, S3 · dos variantes más de `team` · ruta: `frontend` (escritores en paralelo con T3-T5) · nivel: estándar · commit: 4b731e1
- [x] T3 · S1, S2, S3 · dos variantes más de `gallery` · ruta: `frontend` · nivel: estándar · commit: bb01dc2
- [x] T4 · S1, S2, S3 · dos variantes más de `prices` · ruta: `frontend` · nivel: estándar · commit: 370be5d
- [x] T5 · S1, S2, S3 · dos variantes más de `testimonials` · ruta: `frontend` · nivel: estándar · commit: 47c8d7d
- [x] T6 · S1-S6 · verificación: suite completa, controles, los 12 `verify:section` y revisión `security` (zona crítica: escape del contenido y publicación de fotos) · ruta: `qa` + `security` · nivel: estándar · commit: — (sin cambios)
- [x] T7 · S1, S7 · `gallery/Cinta` en pin and scrub, reglas `horizontal scroll` y `motion`, skill `scroll-motion` · ruta: inline · nivel: — · commit: 83dc5ff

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
- L5 — 2026-12-12 Desvío de T1 (decisión técnica, sin cambio de alcance): en lugar de un
  componente `Photo.astro`, `photoImage` en `src/lib/photos.ts` da las `<source>`, el
  `src`, el `alt`, el ancho y el alto, y cada variante escribe su `<picture>`. Motivo: los
  estilos de una variante están acotados a ella y `:global(` está prohibido, así que una
  variante no podría estilizar la imagen de un componente hijo.
- L6 — 2026-12-12 T1 (suite de la plantilla 1022/1025: 0 fallos, 2 saltados de symlink, 1 todo de S1, 632 s): ROJO `sections-default` (composición de 7 tipos, sin enlaces
  "Equipo", "Precios" ni "Testimonios") y `brief-photos` (falta `MAX_PHOTO_BYTES`) →
  VERDE. Calibración de S6 sobre ruido determinista de 1600 × 1067: con sigma 1,2 el WebP
  pesa 330 KB a calidad 80 y 219 KB a 60; el ruido puro no entra ni a 50. Escalones: AVIF
  60/50/40, WebP 80/70/60/50. `sections-variants` sobre los 4 tipos: 14/14 (suma el brief
  `people` para los datos sin confirmar y "García López"). `verify:section` 4/4 en las 4
  `Clasica`. Diferencial S5 contra `f3ab6e0` (3 ejemplos + small, content, adversarial y
  changed, 14 páginas): 0 diferencias en texto visible, ids, enlaces y JSON-LD. Desvío
  menor: el CSS de un sitio sin estas secciones sube de 8.259 a 10.144 bytes, porque la
  composición por defecto importa las 4 variantes aunque no rendericen; US-25 elige la
  composición por el material. El test de S1 (tres variantes por tipo) queda como `todo`
  hasta T2-T5. Las fotos del fixture de verificación se dibujan en la copia
  (`writeFixturePhotos`): no se commitea ninguna imagen.
- L7 — 2026-12-12 T2-T5: los escritores `frontend` (estándar) corrieron en paralelo en el
  mismo árbol, con superficies disjuntas, y ninguno salió de la suya (8 archivos nuevos).
  Variantes: equipo `Circulos` y `Directorio`; galería `Mosaico` y `Cinta` (tira con
  `scroll-snap`, enfocable con `tabindex="0"` y nombre accesible); precios `Tarjetas` y
  `Carta`; testimonios `Tarjetas` y `Destacado`. Chequeo del lead: sin `set:html`,
  `style=`, `:global(` ni rutas de archivo; las fotos solo por `photoImage`;
  `verify:section` repetido en `gallery/Cinta` y `gallery/Mosaico` (4/4). Se quitó el
  `todo` de S1. Costura: suite de la plantilla 1051/1053 (0 fallos, 2 saltados de
  symlink, 0 todo, 638 s); `verify:section` 4/4 en las 12 variantes de los 4 tipos.
  Pendiente de S1: la revisión visual manual de las 12.
- L8 — 2026-12-12 T6. `qa` (estándar) aprobó: `npm test` desde la raíz dio
  herramientas 83/83 y plantilla 1051/1053 (0 fallos, 2 saltados de symlink, 639 s). S3,
  S4 y S6 pasan con tests y file:line; S2 y S5 pasan en lo que pudo correr: los 12
  `verify:section` y el diferencial son lo reportado por el lead (L6, L7), porque el guard
  los bloquea (#110). S1 queda parcial: falta la revisión visual manual de las 12.
  Advertencia: ningún fixture pasa a una variante de galería un ítem sin `confirmedBy`
  (lo filtra `parseRelevamiento` y lo prueba `brief-photos`). `security` (estándar)
  aprobó sin bloqueantes, altos ni medios. Bajos: una foto que no entra cuesta hasta 7
  codificaciones, cada una con su decodificación, y las listas de fotos no tienen tope
  de cantidad (ya era así en la base); el error de S6 nombra la ruta del archivo en el
  log del build, nunca en `dist/`. `npm run controls` del lead: 21/22, con
  `[address] check:behavior` fallado mientras la suite de `qa` reconstruía `dist/` en
  paralelo; repetido solo después de un build limpio, OK al 100 %. Los otros 21 dieron OK
  (Lighthouse en umbral en las 3 variantes, `deps` sin altas).
- L9 — 2026-12-12 revisión visual de S1, pedido del developer (literal): "la galería en
  http://localhost:4403/ tiene un scroll feo con una barrita abajo que rompe con la
  estética de la página. Debemos ser super pro en eso... todo lo que sea scroll quiero
  que tomemos a los mejores referentes, como lo son por ejemplo los de Apple. Ellos
  tienen 5 conceptos para scrolls: 1. Image secuence (cuando al ir scrolleando va
  cambiando la imagen como si fuera un video). 2. Pin and scrub (secciòn fija y el scroll
  mueve lo de adentro): quizàs esta aplicarìa acà. 3. Text highlight (texto que se
  ilumina mietras bajas con el scroll. 4. Scale reveal (la foto empieza chiquita y con el
  scroll se va agrandando). 5. Stacked cards (con el scroll se van apilando-desapilando
  las tarjetas): también puede ser una opción para este caso. Me gustaría que aproveches
  estos conceptos cada vez que se pueda, porque lo utilizan las páginas vanguardistas.
  Podemos usar uno o los 5 conceptos. Guardalos en memorio o si es necesario, armá un
  skill con esta info". Se suma S7 y T7. Base técnica: `animation-timeline` es Baseline
  desde Firefox 159 (27/10/2026); Chrome 115 y Safari 26 ya lo tenían. Sin JavaScript.
- L10 — 2026-12-12 T7 (inline). RED: los 4 tests nuevos de `sections-rules` fallaron
  sin las reglas; con las reglas, la biblioteca falló en `gallery/Cinta.astro:61
  horizontal scroll`. GREEN: la Cinta es un track de 250/350/450 svh (según 2-3, 4-6 o
  7+ fotos) con un bloque sticky bajo el header y la tira animada con `view-timeline`;
  `sections-rules` 19/19, `verify:section gallery/Cinta` 4/4, variantes de galería
  12/12, `chrome-header` 13/13 (el parser de movimiento pasó a `test/lib/motion.mjs`),
  `astro check` 0 errores. Chromium sobre el preview: a 1280 px la última foto va de
  1872 a 1184 px con el título fijo; a 360 px de 870 a 344 px; sin overflow lateral; con
  `reduce`, grilla quieta de 483 px. Skill nueva `.agents/skills/scroll-motion` (los 5
  recursos, cómo hacerlos en CSS y las reglas), cargada por el rol `frontend`.
  Suite de la plantilla: 1056/1058 (0 fallos, 2 saltados de symlink, 490 s). Commit 83dc5ff.
- L11 — 2026-12-12 revisión de RDD (lente reliability): aprobada sin bloqueantes, acuse hecho. Avisos: el scrub de la Cinta sin test automático y la calibración del encoder en el test de S6 (`brief-photos`, de T1: queda como follow-up). Test nuevo `gallery-cinta` (Chromium, 360 y 1280 px, `reduce` y una sola foto): 4/4; con la Cinta anterior falla 3/4. Commit c8a862a. Revisión visual del developer sobre los 3 previews (literal): "mucho mejor! Avancemos!". S1 queda cumplida.
- L12 — 2026-12-12 segunda revisión de RDD (test `gallery-cinta`): aprobada, acuse hecho. Se corrigió su aviso WARNING: con `reduce` y con una sola foto el test no scrolleaba (la página era más corta que el viewport) y "la tira nunca se mueve" era vacía. Ahora la galería va entre otras secciones y el test exige que `scrollY` cambie en cada paso: 4/4; con la guarda `no-preference` quitada de la Cinta, el caso `reduce` falla. Pendientes como sugerencias: la espera de un frame y `reduce` solo a 1280 px.
- L13 — 2026-12-13 merge de `main` (#117) con conflicto en `brief-photos.test.mjs`: se conservaron los tests de los dos lados; suite de la plantilla 1061/1063 (0 fallos). Revisión de RDD sobre la rama contra el `main` nuevo: aprobada; aviso WARNING: con `scroll-behavior: smooth` de la plantilla, el `scrollTo` del test `gallery-cinta` podía medir a mitad del desplazamiento. No se reprodujo (Chromium headless lo resuelve antes del frame), pero el test ahora salta con `behavior: 'instant'` y exige estar a 1 px del paso antes de medir: 4/4.
- L14 — 2026-12-13 cierre. PR #118 mergeado (`19327ef`). `npm test` sobre `main`: CLI 788 + 2 saltados (43 archivos), herramientas 83/83, plantilla 1061/1063 (0 fallos, 2 saltados de symlink, 530 s). Épica #22 tildada; #112 punto 3 resuelto; seguimiento en #119. Se destraba US-25 (#105).
