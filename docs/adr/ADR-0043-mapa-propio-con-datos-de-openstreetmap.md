# ADR-0043 — El mapa de Ubicación se dibuja con la paleta del sitio, desde calles de OpenStreetMap bajadas una vez

- **Estado:** Aceptada (2026-12-31, Andy: "sí, apruebo")
- **Fecha:** 2026-12-31
- **Reemplaza:** ADR-0030 en parte (fila *Mapa*: hoy solo un botón, o el embed de Google a pedido) y el invariante "el CLI no
  abre ninguna conexión" (US-18, FR-012), con una única excepción
- **Afecta a:** `packages/cli`, esquema del brief, `templates/site` (`location/*`), relevamiento (paso 5)

## Contexto

Andy pidió un mapa de fondo en Ubicación, "a modo informativo de un primer vistazo", para todos los sitios; que sea gratis,
"que no quede fuera del diseño" y "que respete las paletas al menos light and dark" (2026-12-31, piloto de US-27). El
embed de Google no cumple: trae su propio diseño, scripts y cookies de terceros, y abre la CSP. El prototipo tomó 267 calles
reales, pesó 5 KB y tomó los colores del sitio en claro y oscuro.

## Decisión

1. **El mapa es un SVG propio**, con calles, plazas, agua, vías y unos pocos nombres de calles, coloreado solo por los tokens
   del sitio. Va en el repo del cliente: la página no pide nada a terceros y la CSP no cambia.
2. **Un comando nuevo, `specmate map <slug>`**, baja los datos **una vez** de la API pública Overpass de OpenStreetMap y
   dibuja. Es la **única** conexión del CLI: un archivo, un host fijo por HTTPS, con tope de tamaño y de tiempo.
   `test/no-network.test.ts` la admite solo ahí. El build y la publicación siguen sin red.
3. **Sale solo un recuadro de coordenadas**, nunca el nombre, la dirección ni otro dato del cliente. El pedido se identifica
   como SpecMate.
4. **Las coordenadas las carga y confirma Harvi** en el paso de datos (`brief.geo`, que ya existe). No se geocodifica una
   dirección ni se copian datos de Places (ADR-0029, ADR-0040).
5. **Lo bajado es dato no confiable:** se valida, los nombres se escapan y el SVG pasa la misma lista cerrada que un dibujo
   de rubro, con texto permitido solo en los nombres.
6. **Harvi mira el mapa y lo confirma** antes de publicarlo: un pin mal puesto es un dato falso (constitución XI).
7. **Atribución visible** "© OpenStreetMap", con enlace a su licencia (ODbL).
8. **Sin coordenadas confirmadas no hay mapa:** la sección queda como hoy. El mapa es una referencia; para ir está "Cómo
   llegar", que abre Google Maps en otra pestaña o, en un celular, deja elegir la aplicación.

## Alternativas descartadas

| Alternativa | Por qué no |
|---|---|
| Embed de Google Maps | Diseño ajeno, scripts y cookies de terceros, `frame-src` en la CSP y peor Lighthouse |
| Imagen de Google Static Maps | Es paga, pide clave y no permite guardarla en el sitio |
| Imágenes (tiles) de OpenStreetMap | Su política no admite este uso, y no toman la paleta |
| MapLibre u otro mapa interactivo | Necesita JavaScript en el cliente (ADR-0030) |
| Pedir los datos en cada build | El build dependería de la red y cambiaría solo |

## Consecuencias

**Positivas:** mapa gratis, liviano, sin rastreo y con la marca del cliente, que acompaña el modo claro y el oscuro.

**Negativas (costo asumido):**
- El CLI deja de ser 100 % sin red: una excepción que hay que cuidar.
- Overpass es un servicio público con cupo y sin garantía: si no responde, se reintenta más tarde y el sitio sale sin mapa.
- El mapa es una foto del día en que se bajó: una calle nueva no aparece hasta volver a correr el comando.
- Si los datos de una zona son pobres, el mapa también.

**Cómo se impone:** `no-network.test.ts` con un único archivo admitido; tests del comando con respuestas grabadas (sin red,
respuesta enorme, inválida, nombre con código); `check:origins` y la CSP sin cambios; un test exige la atribución si hay mapa.

**Revisar cuando:** el volumen supere unas decenas de mapas por día (Overpass pide instancia propia para un uso intenso), o un
cliente necesite un mapa interactivo.
