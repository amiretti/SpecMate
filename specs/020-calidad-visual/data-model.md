# Modelo de datos: US-27

## Brief (`relevamiento.json`, zona crítica)

Dos claves opcionales. Un brief sin ellas sigue siendo válido (FR-011).

| Clave | Forma | Regla |
|---|---|---|
| `brief.differentiator` | `{ text, source, confirmedBy }` | De 1 a 280 caracteres visibles, el tope de `steps.profile`; las mismas reglas de texto que `tagline` |
| `brief.action` | `{ value, source, confirmedBy }` | `value` es `call`, `whatsapp`, `book`, `visit` o `quote`; otro valor falla nombrando `brief.action.value` |

- Salen de `business.differentiator` y `goal.action`, solo confirmados. `source` es el archivo del cliente; si el valor sale
  de la tabla de rubros, dice `tabla de rubros`.
- Una clave de más, o sin `source`, falla nombrando la ruta. Sin `confirmedBy` no se publica, como el resto.
- El público, el tono y el rubro siguen sin publicarse.

## Botón principal (`site.action`)

| Acción | Texto | Destino, en orden |
|---|---|---|
| `quote` | Pedir presupuesto | WhatsApp, teléfono, correo |
| `book` | Reservar | WhatsApp, teléfono, correo |
| `call` | Llamar | teléfono, WhatsApp, correo |
| `whatsapp` | Escribir por WhatsApp | WhatsApp, teléfono, correo |
| `visit` | Cómo llegar | `directionsUrl`; sin dirección confirmada, no hay botón |

Cuando el destino es otro canal que el que nombra el texto (`call`, `whatsapp`), el texto es el del canal real
("Llamar", "Escribir por WhatsApp", "Enviar un correo"; `src/lib/action.ts`), nunca uno falso.

## Composición (`composition.json`)

`drawing`, opcional, en la raíz: `{ "$schemaVersion": 1, "drawing": "taller-mecanico", "sections": [...] }`. Es un nombre de
`src/assets/drawings/`; sin archivo, el build falla nombrándolo. No es un dato del cliente: es una elección de diseño, como
la variante. Con una foto de portada confirmada, no se usa.

## Ritmo (tabla en la plantilla, no se persiste)

Una fila por variante: `{ layout, scale, ground? }`.

| Campo | Valores |
|---|---|
| `layout` | `stack`, `split`, `grid`, `list`, `feature` |
| `scale` | `display` (solo la portada), `large`, `regular` |
| `ground` | fijo (`base`, `tint`, `inverse`), o ausente: lo asigna el ritmo |

### Recursos de movimiento (FR-007)

Cada variante que mueve algo declara su recurso y desde cuántos ítems luce; con menos, queda quieta y completa.

| Recurso | Dónde rinde | Desde | En el celular |
|---|---|---|---|
| Tarjetas apiladas | Testimonios (en precios no: se comparan) | 2, ninguno largo | Se apilan igual |
| Tarjetas que se deslizan (swipe) | Testimonios | 2 | Con el dedo (`scroll-snap`, sin barra a la vista, y una tarjeta que asoma); flechas y puntos solo donde el navegador los da |
| Pin and scrub | Equipo (hasta 6, y solo si lo que se dice de cada uno entra entero), galería | 2 en equipo, 3 en galería | Igual; en una pantalla baja, quietos |
| Foto que crece | Portada, foto destacada | 1 foto | Igual |
| Texto que se ilumina | Nosotros, el diferencial | un párrafo | Igual |

`compose` propone una de estas variantes con su motivo, según cuánto contenido confirmado hay y qué largo tiene
(`packages/cli/src/domain/scenes.ts`): como mucho tres por página y nunca dos seguidas. Harvi confirma, como toda variante.

**Invariantes:** exactamente una sección con `scale: display`; ningún par seguido con `layout`, `ground` y `scale` iguales;
una sección a medida entra como `stack` y `regular`; el resultado depende solo de la composición.

## Mapa de Ubicación (ADR-0043)

### Archivo: `src/assets/map/ubicacion.svg` en el repo del sitio

- `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 800" aria-hidden="true">`, con el punto confirmado **exactamente en
  800,400**. Cubre unos 1.900 × 950 m.
- Hijos, en este orden y como mucho uno de cada uno; el que no tiene datos no está:
  `<path class="park" d="…"/>`, `water`, `rail`, `minor`, `mid`, `major`, y `<g class="names">` con hasta 7
  `<text x y transform="rotate(a x y)">nombre</text>`.
- `d` solo con `M`, `m`, `l`, `z`, enteros, `-`, `,` y espacios. Un nombre tiene de 1 a 40 caracteres visibles, sin control,
  bidi ni invisibles, y va escapado (`&amp;`, `&lt;`, `&gt;`). Ningún otro elemento, atributo, color ni estilo.
- Tope: 40 KB. Clases y colores los pone la plantilla.

### Brief

| Clave | Forma | Regla |
|---|---|---|
| `brief.geo` | `{ latitude, longitude, source, confirmedBy }` | Ya existe en el esquema |
| `brief.map` | `{ file, sha256, source, confirmedBy }`, opcional | `file` es exactamente `src/assets/map/ubicacion.svg`, un archivo regular dentro del repo que cumple lo de arriba. Confirmado, exige `brief.address` y `brief.geo` confirmados; si no, falla nombrando el que falta |

**`sha256`** (64 hexadecimales, obligatorio): el del archivo que Harvi confirmó. El build lo compara con los bytes que lee y falla si
difieren: un mapa vuelto a bajar o editado a mano no se publica con la confirmación del anterior (revisión de `security`). El
SVG no lleva saltos de línea, para que git no cambie sus bytes en Windows.

El sitio lee `site.map` (`{ file, sha256 }`), presente solo si está confirmado. Sin él, Ubicación queda como antes. Con él, la
atribución "© OpenStreetMap", enlazada a `https://www.openstreetmap.org/copyright`, está siempre visible.

### CLI

- `specmate data <slug> set geo <latitud> <longitud>`: campo opcional de `steps.business`, con las reglas del esquema (rango;
  números decimales con punto). Cambiarlo lo desconfirma, como todo dato.
- `specmate map <slug>`: exige dirección y coordenadas confirmadas. Baja, dibuja, escribe el SVG y guarda
  `steps.map = { version: 1, state: "found", file, sha256, latitude, longitude, fetchedAt }`. Imprime la ruta del archivo, qué
  calles nombra y que falta mirarlo. Repetirlo lo reemplaza y vuelve a `found`.
- `specmate map <slug> confirm`: lo confirma Harvi (`state: "confirmed"`, `confirmedBy`).
- `specmate map <slug> remove`: borra el archivo y el paso.
- `specmate brief`: publica `geo` y `map` solo confirmados, con `source` "OpenStreetMap" en el mapa; recalcula el sha256 del
  archivo; un mapa hecho para otras coordenadas es un faltante ("volvé a correr specmate map").
- **Pedido:** `POST https://overpass-api.de/api/interpreter`, sin redirecciones, 30 s y 5 MB como máximo, `User-Agent:
  SpecMate/<versión>`. En el cuerpo van solo la consulta y el recuadro. Un 429, un 5xx, sin red o una respuesta inválida: error
  claro, sin tocar nada.
