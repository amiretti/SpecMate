# Guion de validación: US-25

Zona crítica (esquema del brief, archivos del cliente al sitio) y AC-11 manual. Todo con clientes inventados.

## 1. Un rubro de punta a punta

1. `specmate new taller-demo` y `specmate inventory taller-demo --clients packages/cli/test/fixtures/rubros`.
2. Pasos de US-17 a US-19 con las propuestas fijas del fixture (`profile propose < profile.json`, `sections pick`,
   `data ...`, `logo`, `domain workers`).
3. `specmate compose taller-demo` muestra la base con motivos. Después
   `specmate compose taller-demo propose < compose.json` y `compose confirm all`. Esperado: `composition.json` en la
   raíz del sitio.
4. `specmate content taller-demo propose < content.json`, y después `content confirm all`. Esperado: las fotos en
   `src/assets/photos/` con nombre `team-xxxxxxxx.jpg`, nunca el del cliente.
5. `specmate brief taller-demo`, y después `npm run build` y `npm run controls` en el sitio. Esperado: todo en verde.

## 2. Lo que tiene que fallar (cada uno sin escribir nada)

- Una cita que no está en el archivo, en `content propose`: exit 1 nombrando `team[0].quote`.
- Un testimonio con `"source": "google-maps.txt"`: exit 1 nombrando `testimonials[0].source`.
- `compose propose` con `"variant": "NoExiste"`: exit 1 nombrando la variante.
- Una sección a medida sin `custom: true`, o con un texto escrito en el `.astro`: el build falla nombrándola.

## 3. Ajuste (AC-3)

Con `compose set gallery Mosaico`, `compose confirm`, `git status` en el sitio: cambian solo `composition.json` y
`relevamiento.json`.

## 4. AC-11 (manual)

Construir los tres rubros (`restaurante`, `taller-mecanico`, `ferreteria`). Para cada uno, abrir el preview a 360 y
1280 px y anotar el consumo de tokens de la sesión. Esperado: tres sitios que se ven distintos, con cada uno bajo
450k tokens.
