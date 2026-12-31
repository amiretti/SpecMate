# templates/site

La plantilla de la que sale cada sitio de cliente (ADR-0030, ADR-0035, ADR-0037).
`specmate new` la copia a un repo propio del cliente; no es un workspace de este
monorepo.

## Invariantes de todo sitio

- **Astro 7, salida estática, sin JavaScript en el cliente** salvo una isla con motivo
  escrito en el brief.
- **Nada inline:** ni `<script>` ni `<style>` ni atributos `on*=` ni `style=` en `dist/`.
  La CSP no lleva `unsafe-inline` ni `unsafe-eval` (`script-src 'none'`).
- **Única excepción: el JSON-LD** (ADR-0035). Un solo `<script type="application/ld+json">`
  por página, generado por `src/lib/jsonld.ts`, que escapa `<`, `>` y `&`. `set:html` solo
  existe en `src/components/JsonLd.astro` y solo recibe esa salida (ADR-0037). Los tests
  `no-inline-code` y `no-set-html` lo imponen.
- **El sitio se construye desde `relevamiento.json`** (US-14), en la raíz del repo: `$schemaVersion`, el `brief`
  con lo que el sitio publica y, opcional, `steps` (el build lo ignora). Lo valida `parseRelevamiento`
  (`src/lib/site.ts`), la única definición del esquema, al construir: todo dato publicable lleva `source` y
  `confirmedBy` (quién, cómo y cuándo); un obligatorio sin ellos rompe el build nombrando su ruta
  (`brief.contact.email.confirmedBy`); un opcional sin `confirmedBy` no se publica; una clave desconocida rompe el
  build. Obligatorios: `site.url` (https, solo el origen; vale la de Workers), `name`, `tagline`, `about` y **un
  canal de contacto confirmado** (`contact.phone`, `contact.whatsapp` o `contact.email`, canales separados: un
  WhatsApp no genera "Llamar"). Opcionales: `image` (la foto de portada, `{ file, alt }`; US-25 T015), horarios, dirección, zona, `geo`, `mapsUrl`, perfiles, FAQ, `credentials` (datos que exige el
  rubro, como una matrícula: `{label, value}`, como texto en el pie; US-19), `sections`
  (contenido libre: texto o lista), `team`, `gallery`, `prices` y `testimonials` (US-22: listas con el patrón de la
  FAQ; el autor de un testimonio se guarda `{ given, family? }` y el sitio recibe solo "Marta G."; un testimonio cuya
  `source` nombra Google, Maps u otra plataforma de reseñas rompe el build), `custom` (US-25: el contenido de cada
  sección a medida por su nombre de componente, `{ title, text | items }` con los topes de una sección libre) y `logo` (claro y oscuro, SVG, PNG, JPEG o WebP directamente en `src/assets/brand/`, nunca fuera del repo).
  El logo se lee de la ruta validada y se procesa con `sharp` directamente (`src/lib/logo.ts`), no con
  `astro:assets`, para que solo el archivo confirmado llegue a `dist/` (`src/pages/brand/[file].ts`): todo logo,
  SVG incluido, pasa a AVIF y WebP al doble del alto del header y el original no se publica. El SVG viene del
  material del cliente y puede traer scripts, handlers, hojas de estilo o enlaces: se rasteriza en vez de filtrarse
  (revisión de seguridad de US-14), dibujado a ese alto. Otro formato rompe el build. Un logo o un
  `src/assets/brand/` que sea symlink tiene que resolver dentro del repo y en su propio `src/assets/brand/`.
  Las fotos de portada, equipo y galería siguen la misma garantía en `src/assets/photos/` (PNG, JPEG o WebP; `assetPath`):
  `src/lib/photos.ts` publica solo las confirmadas, en AVIF y WebP, a 1040 px (equipo) o 1600 px (galería) como máximo, y la portada a 480, 800 y 1200 px,
  y sin agrandar, como `/photos/photo.<hash>.<ext>` (`src/pages/photos/[file].ts`), sin EXIF ni el nombre del archivo
  del cliente. Cada formato pesa como mucho 250 KB (ADR-0030): si no entra, se recomprime con menos calidad y, si
  tampoco, el build falla nombrando el archivo (US-24). La portada sale además en JPEG para `og:image` (`shareImage`).
  Sin portada confirmada no hay foto en el hero, ni `og:image`, ni `image` en el JSON-LD: `vidriera.jpg` es solo de los
  ejemplos y nunca la reemplaza (US-25 T015). Las variantes de equipo y galería las muestran con
  `photoImage`; una foto confirmada se publica aunque la composición no tenga esa sección. Todo texto publicable tiene tope en caracteres visibles (`TEXT_LIMITS`, US-22): superarlo rompe el build
  nombrando la ruta, el largo y el tope; el CLI mantiene los suyos iguales o menores.
  `exampleNotice` (el aviso de negocio inventado) es texto de la plantilla, sin procedencia (US-22 D2).
  `SITE_DATA` elige otro archivo (las variantes y los fixtures de los tests); los ejemplos son
  `src/data/examples/*.relevamiento.json`, inventados y marcados.
- **Todo el contenido sale del brief confirmado** y se renderiza escapado. Nada de
  texto de relleno, testimonios o preguntas frecuentes inventadas, ni datos copiados de
  Google Maps o Places.
- **Maps y la dirección son opcionales.** El schema.org sale del caso: `LocalBusiness`
  con `address`, `LocalBusiness` con `areaServed`, u `Organization` para negocios solo
  online. "Cómo llegar" y la sección "Ubicación" aparecen solo con dirección confirmada; con solo zona de atención la
  sección se titula "Zona de atención" y muestra solo la zona (US-23, `locationTitle`). El enlace usa el
  `mapsUrl` confirmado si existe y si no la dirección. `geo` va al JSON-LD solo con dirección.
- **GEO y AEO:** los datos del negocio coinciden entre el HTML, el JSON-LD y los
  metadatos; los crawlers de IA están permitidos por defecto en `robots.txt`
  (`src/lib/ai-crawlers.ts`), con un ajuste por sitio para bloquearlos. Sin `llms.txt`.
- **Biblioteca de secciones** (US-20, ADR-0040 punto 3): una variante es `src/sections/<tipo>/<Variante>.astro`, con
  `<tipo>` de `SECTION_TYPES` (`src/lib/sections.ts`, igual al del CLI; lo controla `packages/cli/test/section-types.test.ts`)
  y se encuentra por su ruta, sin registro. La composición vive en `composition.json`, en la raíz del repo del sitio y versionada
  (`{ "$schemaVersion": 1, "sections": [{ key, reason, custom? }] }`; `reason` de 1 a 200 caracteres visibles, sin caracteres de control, bidi ni invisibles, como pide el CLI; la escribe
  `specmate compose`, US-25), y `SITE_COMPOSITION` la reemplaza en tests y variantes (también como lista de
  `"<tipo>/<Variante>"`). Un archivo inválido rompe el build nombrando el archivo y el índice; el módulo virtual `virtual:specmate/sections` (`scripts/sections-plugin.mjs`)
  importa solo las variantes nombradas, porque un `import.meta.glob`, eager o lazy, mete en la página el CSS de todas.
  Una variante nombrada sin archivo rompe el build nombrándola. `index.astro` no escribe secciones a mano: sin composición
  usa `DEFAULT_COMPOSITION`, la variante `Clasica` de cada tipo (US-23, US-24). Los ids son del tipo (`SECTION_IDS`), así que
  una composición lleva una variante por tipo, y un tipo repetido rompe el build. Una variante no renderiza nada si
  `hasSection(tipo, site)` es falso, y el header enlaza solo a las secciones de la composición con datos (`navLinks`; "Servicios" va a la primera sección libre).
  Horarios (`hours`) y ubicación (`location`) son dos secciones. Servicios son las secciones libres del brief.
  **Sección a medida** (US-25 FR-008, FR-009; ADR-0032 §5): lo que la biblioteca no tiene vive en el repo del cliente,
  `src/sections/a-medida/<Nombre>.astro`, con clave `a-medida/<Nombre>` y `custom: true` en la composición (en la forma de
  lista, `{ "key": "a-medida/<Nombre>", "custom": true }`); sin la marca, o con `custom` sobre un tipo de la biblioteca,
  el build falla nombrándola. Su contenido sale solo de `site.custom.<Nombre>`, no va al header y no tiene id de
  `SECTION_IDS`. Una clave de `brief.custom` que no nombra una sección a medida de la composición rompe el build
  (`checkCustomContent`, en `Base.astro`). Pasa las mismas reglas que una variante más `literal text` (un texto escrito en
  la sección falla, con archivo y línea, esté en el marcado, en `{}`, en una constante, en un atributo que se ve o se
  escucha o en el CSS; `test/lib/literal-text.mjs`, sobre el árbol del compilador de Astro) y `verify:section -- a-medida/<Nombre> --from <carpeta>`, con el contenido
  inventado `CUSTOM_CONTENT` (`test/fixtures/sites/a-medida.mjs`); si no renderiza nada con él, falla. La plantilla
  nunca trae una: las de prueba están en `test/fixtures/sections/a-medida/`. El
  contrato completo de una variante está en `src/sections/README.md`. Las variantes de
  prueba viven en `test/fixtures/sections/` y entran solo a una copia temporal (`test/lib/template-copy.mjs`).
  Una variante usa solo tokens y sus estilos quedan en ella: sin `style=`, `is:global`, `:global(`, hojas de estilo
  importadas en el frontmatter ni `<link>`. Lo controla
  `test/lib/section-rules.mjs` (carpeta de tipo, nombre, literales con archivo y línea), y en Chromium `sections-rules`.
  En celular (320 y 360 px) ninguna variante desborda la página, y un teléfono o un precio se lee entero en una línea:
  lo prueba `test/narrow-screen.test.mjs` sobre todas las variantes; `check:behavior` no mide el desborde.
  Una variante se verifica sola con `npm run verify:section -- <tipo>/<Variante> [--from <carpeta>]` (`scripts/verify-section.mjs`):
  aplica primero esas reglas a la variante (un hallazgo falla antes de construir), construye una copia con el brief inventado `test/fixtures/sites/section.mjs` (con datos para todos los tipos), con y sin la variante, y corre `a11y`,
  `behavior`, `html` y `weight`; cada línea nombra la variante.
- **Header y footer** (US-21, ADR-0040 punto 3): variantes en `src/chrome/<parte>/<Variante>.astro`, con `<parte>` de
  `CHROME_PARTS` (`src/lib/chrome.ts`: `header`, `footer`). No son tipos de sección. Siguen las mismas reglas que una
  variante de sección, y las controla `chromeFindings` de `test/lib/section-rules.mjs` (`test/chrome-rules.test.mjs`).
  Hasta que una opción de E3 elija una, `Base.astro` usa la variante por defecto: `header/Sticky` (fijo arriba, nav sin
  subrayado y, debajo de 48rem, un menú `<details>` sin JavaScript; `test/chrome-header.test.mjs`).
  El footer por defecto es `footer/Full` (nombre, canales de contacto confirmados y credenciales, sobre la franja
  `inverse`; `test/chrome-footer.test.mjs`). Los enlaces `tel:`, `wa.me` y `mailto:` salen solo de `contactLinks`
  (`src/lib/contact.ts`), que usan la sección de contacto y el footer.
- **Movimiento solo en CSS** (US-21): toda `animation` o `transition` va dentro de
  `@media (prefers-reduced-motion: no-preference)`, y lo controla `chrome-header` sobre el CSS de las 3 variantes. Dos
  secciones seguidas nunca se mueven con el scroll (US-27 FR-007, `scrolls` de `src/lib/rhythm.ts`): la portada (la parte
  `turns` del dibujo) le cede el lugar a la que sigue, y dos escenas juntas (`SCENES`: `gallery/{Cinta,Escena}`, `services/Iluminada`, `team/{Escena,Letras}`, `testimonials/Apilados`) rompen el build
  nombrándolas. Ninguna toca la opacidad de un texto, para que el contraste no dependa del scroll. Se escribe en longhands, porque el minificador mete `animation-timeline` en el shorthand y el
  navegador lo descarta.
- **Ritmo** (US-27, `src/lib/rhythm.ts`): cada variante tiene su fila `{ layout, scale, ground? }` y `Sections.astro` pone
  cada sección en un contenedor con `data-layout`, `data-ground` y `data-scale`. La portada es la única `display` y dos
  secciones seguidas nunca repiten las tres cosas. `global.css` redefine los tokens de color con el par de cada fondo.
- **Dibujo del rubro** (US-27): `src/assets/drawings/<drawing>.svg`, en línea y decorativo, solo sin foto de portada
  confirmada. `src/lib/drawings.ts` (`readDrawing`) lo revisa en cada build: archivo regular, sin links, 8 KB como mucho y
  solo formas y atributos de su lista, con colores por tokens; cualquier otra cosa rompe el build.
- **Mapa de Ubicación** (ADR-0043): `src/assets/map/ubicacion.svg`, el único archivo que acepta `brief.map`, que
  confirmado exige `address` y `geo` confirmados (`site.map`). `brief.map.sha256` es el del archivo confirmado: si los bytes que lee
  el build son otros, falla. Es dato no confiable: `src/lib/map.ts` lo lee contra su
  gramática completa (40 KB como mucho, 6 capas de calles y hasta 7 nombres) y `PlaceMap.astro` lo vuelve a escribir
  escapado, nunca tal cual. La atribución "© OpenStreetMap" va siempre. Los tests usan un mapa inventado
  (`test/fixtures/map/`), nunca datos reales.
- **Estilos desde `src/data/tokens.json`** (custom properties en `/tokens.css`), sin
  valores sueltos en el CSS escrito a mano; fuentes autoalojadas. Las medidas nuevas se derivan de los tokens con
  `calc()` en `global.css`. Archivo Black se carga solo si `font.familyHeading` nombra Arial Black (`headingStack`).
- **Orígenes externos solo de la lista blanca del brief**, con motivo: `brief.allowedOrigins`
  (`{ origin, reason }`, https exacto) en `relevamiento.json`; vacía en las 3 variantes.
- `_headers` versionado con CSP, HSTS (sin `includeSubDomains` por defecto), `nosniff`,
  `Referrer-Policy`, `Permissions-Policy` y COOP. Hosting en Cloudflare Workers con
  `not_found_handling: "404-page"`.
- Dependencias fijadas, lockfile versionado y `ignore-scripts=true`. En `dependencies`
  solo lo que termina en `dist/`; el resto en `devDependencies`. El test de licencias
  controla los dos grupos (constitución 2.2.1).
- **LF en todos los archivos** (`.gitattributes`); Biome formatea con LF.
- **Controles de ADR-0030** (US-12, zona crítica): un script por control en `scripts/controls/`, cada uno con
  `run(dir) → { ok, violations }` y salida ≠ 0 si no cumple su umbral. Un control que no puede medir falla, no pasa
  (constitución VI). Cada uno tiene su sitio que falla a propósito (`test/lib/mutations-*.mjs`) y
  `controls-isolation` prueba que cada mutación rompe solo su control. `check:origins` mide en el navegador y además
  lee `dist/` estáticamente (preconnect, srcset, CSS). `check:links` trata como interno un enlace escrito con la URL
  canónica del sitio (la de `rel="canonical"`) y lo pide al servidor local (#47). Lighthouse sin LHCI, mediana
  de 3, sin la auditoría `robots-txt` (la bloquea nuestra CSP) y con el puerto de DevTools elegido por Chromium
  (#48); `@sentry/node` es un stub local que lanza si se importa (ADR-0038). `check:weight` (US-20) mide lo que una sección suma
  al HTML + CSS + JS frente al build sin ella (`--baseline`), con tope de 30 KB; corre en `verify:section` y no en
  `npm run controls`, que no tiene con qué comparar.
- **Licencias fuera de lista solo por excepción de paquete** (`LICENSE_EXCEPTIONS` en `test/lib/licenses.mjs`,
  ADR-0038); `sentry` y `oxc-parser` no pueden volver al lockfile.

## Comandos

`npm run build` · `npm test` (construye las variantes de ejemplo y corre todo, incluida la
CSP en Chromium y Firefox con Playwright y los sitios que fallan a propósito; ~6-7 min) · `npx astro check` ·
`npx biome check .`

Controles: `npm run check:<behavior|a11y|lighthouse|html|links|secrets|origins> [dir]`, `node scripts/controls/weight.mjs <dir> --baseline <dir>` sobre un build (por
defecto `dist`; `check:origins` toma `--data <relevamiento.json>`) · `npm run check:deps` (`npm audit --audit-level=high`
sobre todo el árbol; necesita red) · `npm run controls` corre todos sobre las 3 variantes (antes:
`npm run build:variants`).
