# Guion de validación: US-27

## 1. Gate del bosquejo

Dos direcciones de `taller-demo`, cada una con captura a 360 y 1280 px. Harvi elige una, o dice qué le falta a cada una.

## 2. AC-10 · piloto

1. Reconstruir `taller-demo` desde su relevamiento, sin tocar HTML ni CSS del sitio: `specmate brief`, `compose confirm all`
   y `npm run build`.
2. Correr los 8 controles y guardar capturas a 360 y 1280 px, al 0, 33, 66 y 100 % del scroll.
3. Harvi abre la vista previa y recorre la página entera, también en un celular real si lo tiene.
4. Pregunta única: **¿se lo mostrarías a un cliente como está?** Un no lleva qué falla, y cuenta como una vuelta de dos.

## 3. AC-15 · los tres sitios

Lo mismo con `restaurante-demo` y `ferreteria-demo`, los tres abiertos a la vez. Además: ¿se ven distintos entre sí?

## 4. Zona crítica

| Caso | Resultado esperado |
|---|---|
| Diferencial inferido, sin confirmar | No está en el brief ni en la página |
| Diferencial con `<script>` | Se ve como texto |
| `brief.action.value` desconocido | El build falla nombrándolo |
| `visit` sin dirección confirmada | No hay botón |
| Brief y composición de US-25, sin cambios | Construyen |
