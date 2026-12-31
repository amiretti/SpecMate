---
name: scroll-motion
description: >-
  Los cinco recursos de scroll de las páginas de referencia (Apple): secuencia de
  imágenes, pin and scrub, texto que se ilumina, foto que crece y tarjetas apiladas, y
  cómo hacerlos en los sitios de SpecMate con CSS puro (animation-timeline, sticky),
  sin JavaScript y sin romper accesibilidad. Usar al diseñar o escribir una variante de
  sección, el header, el footer o la plantilla, y al revisar una que tenga scroll o
  movimiento. No usar para el CLI, scripts ni infraestructura.
---

# Scroll de referencia

Pedido del developer (US-24, L9): el scroll de un sitio tiene que estar a la altura de
las páginas de vanguardia, como las de Apple. **Son recursos disponibles, nunca
obligatorios** (US-27, FR-007): se usa uno cuando la sección tiene contenido para lucirlo, y una página puede no usar
ninguno. Si usa varios, no repite el mismo ni los pone en dos secciones seguidas: si todo se mueve, nada se destaca. Una barra de scroll lateral nunca es la solución.

## Los cinco recursos

| # | Recurso | Qué hace | Dónde rinde |
|---|---|---|---|
| 1 | **Image sequence** | Al bajar, la imagen cambia como un video | Antes y después de un trabajo, un proceso en pocas fotos confirmadas |
| 2 | **Pin and scrub** | La sección queda fija y el scroll mueve lo de adentro | Galería en tira (`gallery/Cinta`), pasos de un servicio, línea de tiempo |
| 3 | **Text highlight** | El texto se ilumina a medida que bajás | La frase del diferencial (`about`), la bajada del hero |
| 4 | **Scale reveal** | La foto empieza chica y crece con el scroll | La foto de portada, una foto destacada de la galería |
| 5 | **Stacked cards** | Las tarjetas se apilan y desapilan con el scroll | Testimonios, servicios, precios en tarjetas |

Se elige por el contenido, no por decorar: un recurso por sección, y solo donde la
sección tiene datos suficientes (por ejemplo, pin and scrub con dos fotos o más).

## Cómo se hacen acá: CSS puro

La CSP es `script-src 'none'`: ningún recurso usa JavaScript. Todo sale de
**scroll-driven animations** (`animation-timeline: view()` o `scroll()`, Baseline desde
Firefox 159, octubre de 2026; Chrome 115 y Safari 26 antes) y de `position: sticky`.

- **Pin and scrub:** la sección es un track alto (`block-size: 250svh` o más, según la
  cantidad de ítems); adentro, un bloque `position: sticky` con
  `inset-block-start: calc(var(--space-5) + var(--space-2))` (el alto del header) y
  `overflow: clip`; lo que se mueve anima `translate` con un `view-timeline` nombrado en
  la sección y `animation-range: contain 0% contain 100%`. Ejemplo vivo:
  `templates/site/src/sections/gallery/Cinta.astro`.
- **Stacked cards:** cada tarjeta `position: sticky` con un `inset-block-start` que crece
  un paso por tarjeta; la que queda debajo se achica (`scale`) con `view()` cuando la
  siguiente la tapa.
- **Scale reveal:** la imagen anima `scale` (o `clip-path: inset(...)`) de chica a su
  tamaño con `animation-range: entry 0% cover 50%`.
- **Text highlight:** cada palabra o línea anima `color` de `--color-text-muted` a
  `--color-text` con `view()`. **Nunca `opacity`.**
- **Image sequence:** sin JavaScript no hay canvas con cientos de cuadros. Se hace con
  pocas fotos confirmadas apiladas, cruzadas con `opacity` en tramos del scroll. Sirve
  para 2 a 6 cuadros, siempre dentro del tope de peso.

## Reglas que no se negocian

1. **Movimiento solo dentro de** `@media (prefers-reduced-motion: no-preference)` **y**
   `@supports (animation-timeline: view())`. Fuera de eso, la sección es una versión
   quieta, completa y legible (grilla, lista). El alto extra del track también va
   adentro: con movimiento reducido no se scrollea en el vacío. Lo controla la regla
   `motion` de `test/lib/section-rules.mjs`.
2. **Sin scroll lateral.** Ninguna variante usa `overflow-x` ni `overflow-inline` en
   `auto` o `scroll`: lo que se mueve de costado lo mueve el scroll de la página. Lo
   controla la regla `horizontal scroll`.
3. **El contraste nunca depende del scroll.** El texto no anima `opacity`. El estado
   apagado de un text highlight ya cumple AA (`--color-text-muted`).
4. **Todo el contenido está en el DOM y en orden**, sin depender del scroll para
   existir. Un lector de pantalla y el teclado lo recorren igual.
5. **Longhands** (`animation-name`, `animation-timeline`, `animation-range`...): el
   minificador mete `animation-timeline` en el shorthand y el navegador lo descarta.
6. **Sticky:** ningún ancestro con `overflow` distinto de `visible`, salvo el bloque
   fijo mismo (`clip`).
7. **Peso:** la variante suma 30 KB como mucho y cada foto pesa como mucho 250 KB
   (ADR-0030). Un recurso que pide más cuadros de los que entran no se usa.

## Efectos de interacción (Harvi, 2026-12-31, todos los sitios)

Ningún enlace se subraya, ni en reposo ni en hover. En su lugar, cuando la sección lo necesite:

| Efecto | Para qué | Cómo está hecho |
|---|---|---|
| **Crossfade** | Pasar de una página a otra, o de un panel a otro, sin corte | `@view-transition { navigation: auto }`; donde no hay soporte, cambia sin efecto |
| **Shared element** | Que el ojo siga lo que estaba mirando: la marca, el título de una tarjeta que se abre | el mismo `view-transition-name` en las dos vistas |
| **Magnification** | Una fila corta de enlaces o íconos, como el menú | `data-effect="magnify"` |
| **Blur** | Que el dato bajo el cursor salte a la vista en una lista, o el fondo de un panel | `data-effect="focus"`; `::backdrop` |

Están en `global.css`, en CSS puro y solo sin preferencia de movimiento reducido. Uno por grupo de enlaces: no se suman.
No cuentan como recurso de scroll.

## Cómo se verifica

- `npm run verify:section -- <tipo>/<Variante>` (reglas, `a11y`, `behavior`, `html`,
  `weight`).
- En Chromium, a 360 y a 1280 px: la posición de lo que se mueve cambia entre el 0 % y el
  100 % del track, lo fijo queda quieto, `scrollWidth` no supera `clientWidth`, y con
  `reducedMotion: 'reduce'` la sección queda quieta y con su alto natural.
- La revisión visual del developer: es la que decide si se ve "de vanguardia".
