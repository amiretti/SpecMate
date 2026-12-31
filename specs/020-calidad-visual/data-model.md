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

**Invariantes:** exactamente una sección con `scale: display`; ningún par seguido con `layout`, `ground` y `scale` iguales;
una sección a medida entra como `stack` y `regular`; el resultado depende solo de la composición.
