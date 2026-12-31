# Modelo de datos: US-25

## `composition.json` (raíz del repo del sitio, versionado)

```json
{
  "$schemaVersion": 1,
  "sections": [
    { "key": "hero/Centrada", "reason": "objetivo: turno" },
    { "key": "gallery/Cinta", "reason": "6 fotos confirmadas: una tira luce más que una grilla" },
    { "key": "a-medida/Carta", "reason": "carta de vinos por copa, no la tiene la biblioteca", "custom": true }
  ]
}
```

| Campo | Regla |
|---|---|
| `key` | `"<tipo>/<Variante>"` con `<tipo>` de `SECTION_TYPES`, o `"a-medida/<Nombre>"`; un tipo por composición; el archivo existe |
| `reason` | Obligatorio, de 1 a 200 caracteres visibles |
| `custom` | `true` si y solo si `key` empieza con `a-medida/` |

Sin archivo: `DEFAULT_COMPOSITION`. Con un archivo inválido, el build falla nombrando `composition.json` y el índice.

## `steps.composition` (en `relevamiento.json`, no se publica)

| Campo | Qué guarda |
|---|---|
| `base` | La composición de la tabla: `[{ key, reason }]`, recalculada si cambia el rubro, el objetivo o las secciones |
| `changes` | `[{ type, variant, reason, state: found \| confirmed, by?, at? }]`: lo que propone el agente o pone Harvi |
| `order` | El orden confirmado, si Harvi lo cambió |

`compose confirm` escribe `composition.json` desde `base` más los cambios confirmados.

## `steps.content` (en `relevamiento.json`, no se publica hasta el brief)

Una lista por destino. Cada ítem lleva `value` (la forma que pide el brief de US-22), `source` (un archivo del
inventario), `quote` (el fragmento del archivo que lo respalda) y `state` (`found` o `confirmed`, más quién y cuándo).

| Destino | `value` (igual al brief) | Fuente |
|---|---|---|
| `sections` | `{ title, text }` o `{ title, items }` | archivo `.txt`/`.md` con la cita |
| `team` | `{ name, role, bio?, photo? }` | ídem; `photo` por número |
| `prices` | `{ concept, price, detail? }` | ídem, o el archivo `prices` |
| `testimonials` | `{ text, author: { given, family? }, context? }` | ídem; nunca una plataforma |
| `gallery` | `{ photo, alt, caption? }` | número de foto del inventario |
| `cover` | `{ photo, alt }`, como mucho una | número de foto del inventario; en el brief es `image` (`{ file, alt }`) |
| `custom.<Nombre>` | `{ title, text }` o `{ title, items }` | ídem a `sections` |

Una foto confirmada se copia a `src/assets/photos/<team|gallery|cover>-<sha8>.<ext>` y su `file` en el brief es esa ruta.

## Brief (`templates/site/src/lib/site.ts`)

Se suma `brief.custom`: un objeto opcional `{ [Nombre]: { title, text | items, source, confirmedBy } }`, con los topes
de `TEXT_LIMITS` de una sección libre. Lo sin confirmar no se publica, y una clave que no nombra una sección a medida
de la composición rompe el build. `team`, `gallery`, `prices` y `testimonials` no cambian de forma: ahora los escribe
`specmate brief` desde `steps.content`.
