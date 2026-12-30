# Contrato: comandos nuevos del CLI (US-25)

Mismas reglas que los pasos de US-17 a US-19:
- sin subcomando muestra el estado (encontré · inferí · falta);
- lo que propone un agente llega por stdin (tope 64 KB) y se valida entero antes de escribir;
- lo elige Harvi por el número que imprime el comando;
- exit 1 nombra el campo.

## `specmate compose <slug> [propose | set <tipo> <Variante> | order <t>,<t>,... | remove <tipo> | confirm [<tipo>|all]]`

- Sin subcomando: la composición base (tabla), los cambios propuestos y confirmados, cada sección con su motivo, y
  las secciones a medida como `a medida · se cotiza`.
- `propose` (stdin): `{ "changes": [{ "type": "gallery", "variant": "Cinta", "reason": "..." }] }`. Rechaza un tipo
  fuera de la composición, una variante sin archivo en `src/sections/<tipo>/` del sitio y un motivo vacío o de más
  de 200 caracteres. Un `a-medida/<Nombre>` se propone igual, con `"type": "a-medida"`.
- `set`, `order` y `remove`: ajustes de Harvi, que quedan confirmados.
- `confirm`: confirma lo propuesto y escribe `composition.json`. Rechaza un tipo repetido o una sección sin datos
  confirmados (`hasSection` falso con el brief armado), nombrándolos.

## `specmate content <slug> [propose | confirm <destino>[<n>]|all | remove <destino><n>]`

- Sin subcomando: cada ítem con su estado, su fuente y su cita, y las fotos del inventario numeradas (con aviso de
  baja resolución).
- `propose` (stdin):

```json
{
  "sections": [{ "value": { "title": "Servicios", "items": ["Cambio de aceite"] }, "source": "info.txt", "quote": "cambio de aceite" }],
  "team": [{ "value": { "name": "Ana", "role": "Mecánica" }, "source": "info.txt", "quote": "Ana, mecánica", "photo": 3 }],
  "prices": [],
  "testimonials": [{ "value": { "text": "...", "author": { "given": "Marta", "family": "Gómez" } }, "source": "opiniones.txt", "quote": "..." }],
  "cover": [{ "photo": 2, "alt": "El frente del taller" }],
  "gallery": [{ "photo": 4, "alt": "Elevador con un auto", "caption": "El taller" }],
  "custom": { "Carta": { "value": { "title": "Vinos por copa", "items": ["Malbec"] }, "source": "carta.md", "quote": "Malbec" } }
}
```

  - Todo `source` es un archivo del inventario.
  - La `quote` tiene que estar literal en un `.txt`/`.md`; si no, **se rechaza el ítem nombrándolo**, a diferencia
    de `profile`, que lo deja inferido.
  - `photo` es un número de foto del inventario.
  - Los textos pasan los topes del brief.
  - Un testimonio cuya `source` nombre una plataforma de reseñas, o cuyo autor no tenga `given`, se rechaza.
- `confirm`: Harvi confirma. Una foto confirmada se copia al sitio (`stage` y después `commit`, como el logo).
- `remove`: saca un ítem. Si es una foto ya copiada, borra la copia.

## `specmate brief` (cambia)

Suma `team`, `gallery`, `prices`, `testimonials`, `sections` y `custom` desde `steps.content` confirmado, con
`source` y `confirmedBy`. Lo no confirmado no se escribe. Sigue validando con `parseRelevamiento` antes de escribir.
