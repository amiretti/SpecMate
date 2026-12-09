# Validación: US-22 (zona crítica)

Desde `templates/site`. Todos los datos son de negocios inventados (principio XII).

| # | Qué | Comando | Esperado |
|---|---|---|---|
| 1 | Esquema nuevo y topes | `node --test test/brief-*.test.mjs` | Verde; cada tope con su caso en el límite y uno por encima |
| 2 | Lo confirmado llega, lo no confirmado no | el fixture con las 4 listas, construido por el test de U3 | Datos confirmados en el HTML de la variante de prueba; ningún texto de un ítem sin confirmar en `dist/` |
| 3 | Fotos | test de U4 sobre `dist/` | Solo `/photos/photo.<hash>.{avif,webp}`; ningún `.jpg`/`.png` original, ningún nombre de archivo del cliente, sin EXIF |
| 4 | `image.alt` | quitar `confirmedBy` de `brief.image` en una copia de un ejemplo y `npm run build` | Falla: `relevamiento: "brief.image.confirmedBy" is required…` |
| 5 | Diferencial | test de U5 | HTML y JSON-LD de los 3 ejemplos idénticos a los de `main` |
| 6 | CLI | `npm test -w packages/cli` | Verde; `specmate brief` escribe `image` con `source` y `confirmedBy` |
| 7 | Todo | `npm test` desde la raíz (~8-9 min) | Verde, con conteo y duración |
| 8 | Revisión | `security` a nivel `máximo` sobre la rama | Sin hallazgos Altos ni Medios abiertos |
