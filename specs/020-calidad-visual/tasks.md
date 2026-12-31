---
spec: spec.md
plan: plan.md
estimacion_total: ~1,3M tok · ~5 sesiones · ~2.500 líneas
---

# Tareas: US-27, calidad visual de la biblioteca de secciones

**Escribe**: el lead, inline, salvo T005 a T007 y T010 (`frontend`). **Verifica**: `security` sobre T002 y T003 (T004); `qa`
una vez por entrega (T009, T012). **Estado**: plan aprobado por el developer (2026-12-31: "sí").

Formato: `- [ ] T### [P] [US#] <entregable> · cierra: AC-n · nivel · est · verifica`. Test primero (constitución IV).

## Fase 0 · Dirección

- [x] T001 [US1] Bosquejo de `taller-demo`: dos direcciones distintas (primera pantalla y dos secciones), HTML y CSS
  estáticos con sus tokens, fuera de la plantilla, con capturas a 360 y 1280 px. Sin contenido inventado. · cierra:
  decisión 1 · nivel: máximo · est: 100k · verifica: Harvi elige una. **Bloquea T005 a T012.**
  · **hecha** (2026-12-31). Harvi eligió **B, "la pieza en la mano"** ("creo que me gusta más b"), sobre A (portada naranja
  con un auto en el elevador). Referencia en `boceto/`: fondo claro, un disco de freno enorme cortado por el borde, una sola
  pieza en el color secundario, Servicios sobre fondo oscuro y un precio destacado.
  - **Para el piloto:** el diferencial tiene que pesar más que en el boceto, donde es un párrafo chico.
  - **Tipografía:** los títulos usan Arial Black, que muchos celulares no traen (ADR-0030 pide autoalojar). **Archivo Black**,
    aprobada por Harvi (plan, decisión 10).

## Fase 1 · PR 1: los datos

- [x] T002 [US1] `brief.differentiator` y `brief.action` en el esquema (**commit propio**, zona crítica), según
  `data-model.md`; tabla del botón en `src/lib/action.ts`. Rutas: `templates/site/src/lib/{site,action}.ts` y sus tests ·
  cierra: AC-3, AC-13 · nivel: máximo · est: 80k · verifica: `node --test templates/site/test/brief-action.test.mjs`
  · **hecha**: rojo (el módulo no existía), verde. La lista de acciones vive en `site.ts`, que el CLI carga solo. El mensaje de
  WhatsApp del botón dice lo que pide la acción.
- [x] T003 [US1] El CLI publica los dos datos confirmados, y `compose confirm` escribe `drawing` desde la tabla de rubros.
  Rutas: `packages/cli/src/domain/{brief,composition}.ts`, `templates/site/src/lib/sections.ts` y sus tests · cierra: AC-2 ·
  nivel: máximo · est: 80k · verifica: `npm run coverage -w @specmate/cli`
  · **hecha**: CLI 1042 y 2 skip, 100 % de ramas en `brief.ts` y `composition.ts`. Dos tests fijaban que el diferencial y la
  acción no se publicaban (D1-B): actualizados por la decisión de §7. Costo asumido: un repo de cliente creado con la
  plantilla anterior no acepta las claves nuevas; todavía no hay ninguno publicado.
- [x] T004 Revisión `security` (bloqueante) de T002 y T003 · nivel: máximo · est: 40k · verifica: `Veredicto: aprobado`
  · **hecha**: `Veredicto: aprobado`, 0 bloqueantes. Dos avisos corregidos (nombre con `&` y `#` en el mensaje; `data-model.md`).
  **Condiciones para T006:** el dibujo es un archivo regular dentro de `src/assets/drawings/` (`lstat` y `realpath`, sin
  links); un test rechaza scripts, `on*=`, `style` y enlaces externos en un dibujo; `set:html` sigue solo en `JsonLd.astro`; y
  AC-3 se prueba sobre `dist/`, con el diferencial escapado.

## Fase 2 · PR 2: base y piloto

- [x] T005 [US1] Ritmo y escala: `src/lib/rhythm.ts`, `Sections.astro` y `global.css`; una fila por variante; sin `rise`
  general. Prueba con todas las composiciones de la tabla de rubros. · cierra: AC-4, AC-5, AC-7 · nivel: máximo · est: 100k ·
  verifica: `node --test templates/site/test/rhythm.test.mjs`
- [x] T006 [US1] Portada y header: `hero/Banda` según la dirección elegida, botón, dibujo `taller-mecanico` y enlace a
  Servicios. · cierra: AC-1, AC-6, AC-8 · nivel: máximo · est: 130k · verifica: `test/first-screen.test.mjs` a 360 y 1280 px
- [x] T007 [US1] Las otras 8 variantes de `taller-demo` y el footer. · cierra: AC-5, AC-8, AC-9 · nivel: máximo · est: 150k ·
  verifica: `npm run verify:section` sobre cada una
- [x] T008 [US1] Crítica de un agente que no diseñó, una corrección, y **AC-10 con Harvi** según `quickstart.md` §2. Como
  mucho dos vueltas. · cierra: AC-10 · nivel: máximo · est: 80k · verifica: manual
  - **Crítica independiente:** "mostrable, con arreglos"; los cinco, aplicados con su test.
  - **Vuelta 1 de 2 (Harvi, 2026-12-31): "se lo mostraría, pero corrijiendo algunas cosas"**, y vale para todos los sitios:
    1. **Mapa** de fondo en Ubicación, gratis y con la paleta en claro y oscuro: ADR-0043 (Aceptada, "sí, apruebo"); T013 y T014.
    2. **"Cómo llegar"** en una pestaña nueva y, en el celular, con elección de aplicación: hecho (`Directions.astro`).
    3. **Ningún enlace subrayado**, ni en reposo ni en hover: hecho, con la regla `underline` en los controles.
    4. **Crossfade, shared element, magnification y blur:** hechos en `global.css`; criterio de uso en `scroll-motion`.
    5. **Menú hamburguesa** en el celular, en todos los sitios, nunca la palabra: hecho (`Sticky.astro`).
    6. **Más recursos de movimiento**, disponibles y no obligatorios: T010 (`data-model.md`). Equipo menos clásico: T015.
  - **Vuelta 2 de 2: aprobado** (Harvi, 2026-12-31): "sí. Me encanta como quedó la sección de equipo... así es como quiero se
    se vea la web... es más ahora es la mejor parte de la web, como que el resto quedó un poco atras...". **AC-10 cumplido.**
    Para la entrega 2: llevar el resto al nivel de `team/Escena`, y una alternativa para un equipo **sin fotos**.
- [x] T013 [P] [US1] Mapa en la plantilla (ADR-0043): `brief.map` en el esquema (zona crítica), control del SVG y las tres
  variantes de `location` con el mapa de fondo, según el prototipo aprobado (`boceto/mapa-*.png`). Ruta: `frontend` · nivel:
  máximo · est: 120k · verifica: `test/map.test.mjs`
- [x] T014 [P] [US1] `specmate map` y `data set geo` en el CLI, con la única conexión en un adaptador. Ruta: `developer` ·
  nivel: máximo · est: 130k · verifica: `npm run coverage -w @specmate/cli`. Después, `security` (bloqueante) sobre T013 y T014.
- [x] T009 `qa` de la entrega 1, con la suite completa. · nivel: estándar · est: 60k · verifica: `Veredicto: aprobado`
  Primera vuelta: `cambios-pedidos` (AC-7, dos secciones seguidas que se mueven; AC-9, sin registro). Corregido: `scrolls` de
  `src/lib/rhythm.ts`, y `npm run verify:section` (2026-12-31) en las 18 variantes tocadas, 4/4 cada una: `about/Clasica`,
  `contact/{Banda,Clasica,Filas}`, `faq/Columnas`, `gallery/Cinta`, `hero/{Banda,Centrada,Clasica}`, `hours/Clasica`,
  `location/{Clasica,Lateral,Panel}`, `prices/Tarjetas`, `services/Lateral`, `team/{Directorio,Escena}`, `testimonials/Destacado`.

## Fase 3 · PR 3: el resto (no empieza sin AC-10)

**Alcance decidido por Harvi (2026-12-31): "B"**, todas las variantes al nivel de `team/Escena`, ~1,3M tokens (el piloto costó
~1,6M contra 500k previstos). Cada escena se muestra antes en un boceto en movimiento y se construye solo si la aprueba.

- [x] T016 [US2] `team/Letras`: equipo sin fotos, con la inicial como retrato y un color de la marca por persona. Boceto aprobado
  (2026-12-31: "B sí"). Si falta la foto de alguno, vale para todos. · nivel: máximo · est: 60k · verifica: `test/team.test.mjs`
- [x] T017 [US2] Bocetos de las escenas de Servicios, Precios, Testimonios y Galería. · gate de Harvi, una por una
  **Construidas:** `services/Iluminada`, `gallery/Escena`, `testimonials/{Apilados,Carrusel}` y `prices/Tarjetas`. Las esquinas siguen el
  estilo de cada marca (Harvi, 2026-12-31: "segun el estilo de cada marca"). El CLI elige la que luce el contenido (`scenes.ts`): como
  mucho tres se mueven por página y nunca dos seguidas. `scroll` lateral solo en un carrusel que se detiene en cada ítem.
  Respuesta (2026-12-31): "me encantaron todos los efecto... el único que me hace un poco de ruido es el de precios... por lo
  general la vista de precios es un poco más estática (con efectos en hovers y quizás podemos aplicar alguno como magnification
  o blur pero no se si conviene mostrar paneles que se apilan aquí. el efecto me encanta, pero lo usaría en otra section".
  Aprobadas: Servicios, Galería y Testimonios. Precios queda quieta, con efectos al pasar el mouse; los paneles que se apilan van a otra sección.
  Precios y Testimonios apilados, bocetos aprobados (2026-12-31: "me encantó! Tiene que ir po ahí definitivamente"): de 2 a 4
  precios, columnas con un destacado que se desliza a la que se mira; con 5 o más, una lista; las opiniones apiladas, alternativa
  al carrusel. Condición: al crecer, un precio nunca tapa la palabra de al lado ("desde"): crecen juntos, y lo mide un test.

- [x] T015 [US1] `team/Directorio` menos clásico, con pocas personas y con fotos o sin ellas (pedido al ver el piloto). Ruta:
  lead · nivel: máximo · est: 40k · verifica: `test/pilot-sections.test.mjs`
- [x] T010 [US2] Las otras 24 variantes y los dibujos `restaurante` y `ferreteria`, con los recursos de movimiento de
  `data-model.md` en `testimonials`, `team` y `gallery`; más testimonios y personas inventadas en los sitios de prueba. · cierra: AC-11, AC-12 · nivel: estándar ·
  est: 300k · verifica: las 33 pasan `verify:section`
  **Hecho:** las 16 variantes quietas que faltaban, sin huecos con 1, 4 o 5 ítems (`test/library-fill.test.mjs`), y los dos dibujos.
  La biblioteca tiene 39 variantes (33 al escribir la spec, más las seis escenas).
- [x] T011 [US2] `restaurante-demo` y `ferreteria-demo` reconstruidos, crítica, y **AC-15 con Harvi**. · cierra: AC-14, AC-15 ·
  nivel: máximo · est: 120k · verifica: manual
  **AC-15, vuelta 1 (Harvi, 2026-12-31): no.** "los sitios no me gustan... dónde están todas las opciones que me diste de sevicios que
  van apareciendo, precios que se resaltan, tarjetas que se apilan? Aparte no veo los mapas en el fondo de la sección de ubicación". Causa:
  los demos guardaban variantes elegidas el 30/12, antes de las escenas, y dos no tenían coordenadas. Corregido en los tres sitios, y en el
  framework: `compose` muestra qué elección anterior tapa una propuesta mejor, y `brief` avisa cada vez que un sitio con dirección no
  tiene mapa.
  **AC-15, vuelta 2: aprobado** (Harvi, 2026-12-31): "ahora sí me gustan más, creo que podría estar mejor el hero en la web de la
  ferretería, pero estamos bien". La portada `hero/Clasica` con foto queda para una mejora aparte.
- [x] T012 Skills `scroll-motion` y `construccion`, `src/sections/README.md`, y `qa` final. · nivel: estándar · est: 80k ·
  verifica: `Veredicto: aprobado`
  Primera vuelta de `qa` (81f79c4): `cambios-pedidos`. B1, una bio larga se cortaba en las escenas de Equipo: ahora solo hay escena si
  lo que se dice de cada uno entra entero (`sceneOf`, con el mismo límite en el CLI), y en una pantalla baja todo queda quieto. B2,
  AC-12: `test/library-one.test.mjs` mide las 39 variantes de los 11 tipos con un solo ítem. B3, AC-14: los tres sitios reconstruidos,
  con los 8 controles y AC-1 y AC-3 a AC-8 medidos a 360 y 1280 px (`specmate-t013/ac14/`, fuera del repo).
  Segunda vuelta (b6930c8): `aprobado`. De su aviso sobre FR-009: `hero/Clasica` y `hero/Centrada`, las que propone `compose`, no
  mostraban nada sin foto; ahora llevan el dibujo del rubro o la inicial (`components/CoverArt.astro`), con su test.
  Tercera pasada (aa24fd8): `aprobado`. Suite, punta a punta y controles de los tres sitios en verde sobre ese commit (PR #129).
