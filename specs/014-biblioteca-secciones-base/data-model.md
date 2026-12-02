# Modelo de datos: US-20

## Contrato de tokens (`templates/site/src/data/tokens.json`, persistido en cada sitio)

Se suma a lo que ya existe (US-16, `TOKEN_PATHS`), sin cambiar ni quitar nada.

| Token nuevo | En `light` y `dark` | Variable CSS | Pareja (fondo → texto) |
|---|---|---|---|
| `color.<modo>.secondary` | sí | `--color-secondary` | `secondary` → `on-secondary` |
| `color.<modo>.on-secondary` | sí | `--color-on-secondary` | |
| `color.<modo>.tint` | sí | `--color-tint` | `tint` → `on-tint` |
| `color.<modo>.on-tint` | sí | `--color-on-tint` | |
| `color.<modo>.inverse` | sí, oscuro en los dos modos | `--color-inverse` | `inverse` → `on-inverse` |
| `color.<modo>.on-inverse` | sí | `--color-on-inverse` | |
| `font.familyHeading` | no | `--font-heading` | |
| `font.size.display` | no | `--font-size-display` | |

- `TOKEN_PATHS` pasa de 28 a 42 hojas: 12 colores (6 por modo) y 2 de tipografía.
- **Parejas** (`PAIRS` en `tokens.ts`): `bg → text`, `surface → text`, `accent → on-accent` y las tres nuevas. Si falta
  un token de una pareja, el mensaje es `tokens.json: token "color.light.on-tint" is missing (pair of color.light.tint)`.
- **Contraste en el CLI** (decisión 6): `CONTRAST_PAIRS` suma `on-secondary/secondary`, `on-tint/tint` y
  `on-inverse/inverse`, con un mínimo de 4,5. `ColorName` suma los seis nombres.
- **Migración:** ninguna. Ningún sitio real tiene `tokens.json` (supuesto 1 de la spec). Un `tokens.json` viejo falla
  con el error de token faltante, nombrado, y no se rompe en silencio (AC-7).

## Composición (provisoria hasta E3)

JSON con la lista ordenada de variantes, `["hero/Split", "services/Cards"]`. Cada elemento cumple
`^(hero|services|…|contact)/[A-Z][A-Za-z0-9]*$`. Entra por `SITE_COMPOSITION`; si la variable no está, la lista es vacía.
Cada variante recibe el `site` validado como prop y no lee nada más.
