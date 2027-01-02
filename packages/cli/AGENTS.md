# packages/cli

El CLI de SpecMate (ADR-0029): lleva un sitio desde la carpeta del cliente hasta la
publicación. Comandos previstos:

| Comando | Qué hace | Épica |
|---|---|---|
| `specmate new <slug>` | Crea `./<slug>`: repo git con un commit, copia de lo que git versiona en `templates/site` (sin artefactos) y el `relevamiento.json` del cliente de ejemplo inventado, con dirección (US-13, US-14) | E1 |
| `specmate inventory <slug> [--clients <dir>]` | Inventaría `<raíz>/<slug>` (raíz: `--clients` o `SPECMATE_CLIENTS_DIR`, fuera del repo de SpecMate) en modo solo lectura y lo guarda en `steps.inventory` de `./<slug>/relevamiento.json`; repetible, conserva las correcciones a mano (US-15) | E2 |
| `specmate texts <slug> [--clients <dir>]` | Convierte a Markdown los PDF y DOCX del inventario (textos, manual de marca y precios) para que los lea el agente, en `<sitio>/.specmate/texts/<sha256 del original>.md`, que git ignora con un `.gitignore` propio (US-26, ADR-0044). No escribe en `relevamiento.json` ni en la carpeta del cliente. Lo que no se convierte (`scanned`, `empty`, `encrypted`, `damaged`, `too-large`, `too-many-pages`, `timeout`, `unsupported-format`) se nombra con su motivo y no corta el resto: sale 0. Un precio que no se puede asignar a su producto sale como `Notice:` con la página | E2 |
| `specmate tokens <slug> [--clients <dir>] [--file <ruta>] [--confirm]` | Traduce el archivo de tokens que encontró el inventario al contrato del sitio (DTCG 2025.10 directo; otro formato, por el mapeo de `steps.tokens`), verifica el contraste WCAG 2.2 AA y escribe `./<slug>/src/data/tokens.json` solo con el mapeo confirmado para ese archivo, completo y con todas las parejas aprobadas (US-16) | E2 |
| `specmate profile <slug> [propose] [--clients <dir>]` · `profile <slug> set <campo> <valor>` · `confirm <campo>` · `pick <campo>` | Pasos 2 a 4 (negocio, objetivo, tono) en `steps.profile`: muestra encontré · inferí · falta; `propose` lee por stdin (tope 64 KB) la propuesta del agente de la sesión, la valida entera y verifica las citas contra los archivos `.txt`/`.md`; `set`, `confirm` y `pick` ("no sé, elegí vos", delegado) los confirma Harvi. Acción y tono sugeridos salen de la tabla de rubros, sin modelo (US-17, ADR-0041) | E2 |
| `specmate sections <slug> [confirm <tipo>... \| remove <tipo> \| order <t>,<t>,... \| pick] [--clients <dir>]` | Paso 6 en `steps.sections`: sin subcomando muestra lo que el rubro confirmado sugiere (tabla `sections` de `CATEGORIES`, sin modelo) y, por sección, qué hay (archivos del inventario) y qué falta (tabla tipo → material de `src/domain/sections.ts`); horarios, ubicación y contacto se muestran como "lo trae el paso de datos", no como falta. `confirm` guarda tipo, orden y lo que falta (nada se inventa); `pick` ("no sé, elegí vos") confirma la sugerencia como delegada; cambiar el rubro conserva lo confirmado y avisa (US-18) | E2 |
| `specmate logo <slug> [file <número> --alt <texto> [--dark <número>] \| wordmark <texto> \| quote] [--clients <dir>]` | Paso 7 en `steps.logo`: el logo es obligatorio como decisión (archivo, logotipo tipográfico o "se cotiza aparte"), siempre confirmado por Harvi; sin resolver, el paso queda pendiente (`isLogoResolved`). `file <número>` elige por el número que imprime el comando (nunca por ruta) un archivo de clase `logo` del inventario y lo copia a `src/assets/brand/logo-claro.<ext>` / `logo-oscuro.<ext>` del sitio (svg, png, jpg, jpeg o webp, hasta 5 MB, firma de los primeros bytes, sha256 igual al del inventario, lectura sin links) y lo valida todo antes de escribir (las copias se preparan como temporales, se guarda `steps.logo` y recién después se renombran); `logoForBrief` arma el `brief.logo` que US-19 usará (US-18) | E2 |
| `specmate references <slug> [add <url> like\|dislike [--note <texto>] \| remove <número> \| confirm <número>]` | Paso 10 en `steps.references`: opcional (ninguna no es falta), nunca se publican, la dirección es `http`/`https` sin credenciales (hasta 500 caracteres), la misma dirección es una sola con la última opinión; `remove` y `confirm` (lo que propuso el `client-reader`) toman el número que imprime `references <slug>`, nunca la dirección (US-18) | E2 |
| `specmate data <slug> [set <campo> <valor> \| set geo <latitud> <longitud> \| phone\|whatsapp <display> <e164> \| address … \| hours add\|clear \| profile add\|remove <url> \| na credential:<id> \| confirm <campo>\|all \| pick tagline]` | Paso 5 en `steps.business`: nombre, frase, "sobre el negocio", contacto, dirección, zona, horarios, Maps, redes, y los datos que exige el rubro (`CATEGORIES.required`, con "no aplica"). Valida con las reglas del esquema del brief al cargar; lo que tipea Harvi queda `found` hasta confirmarlo y cambiar un dato confirmado lo desconfirma; basta un canal de contacto confirmado (ADR-0040). `geo` es opcional, con decimales con punto, y solo de Harvi: el `client-reader` no puede proponerlo (ADR-0043). El `client-reader` lo propone en la clave `business` de `profile propose` (US-19) | E2 |
| `specmate domain <slug> [own <origen> --dns client\|harvi\|third-party \| workers]` | Paso 12 en `steps.domain`: dominio propio (origen `https`, quién maneja el DNS) o la URL de Workers `https://<slug>.<subdominio>.workers.dev`, con el subdominio de la cuenta en `SPECMATE_WORKERS_SUBDOMAIN`; conocida antes del primer deploy, sin red (US-19) | E2 |
| `specmate map <slug> [confirm \| remove]` | El mapa de Ubicación (US-27, ADR-0043): con dirección y `geo` confirmados, le pide una vez a OpenStreetMap las calles del recuadro, las valida, dibuja `src/assets/map/ubicacion.svg` (contrato en `specs/020-calidad-visual/data-model.md`) y lo guarda en `steps.map` como `found`, con su sha256 y sus coordenadas; repetirlo lo reemplaza y vuelve a `found`. `confirm` es de Harvi y exige las mismas coordenadas y el mismo archivo; `remove` borra el archivo y el paso. Si el servicio falla, no cambia nada y no se reintenta solo | E4 |
| `specmate content <slug> [propose \| confirm <destino>[<n>]\|all \| remove <destino><n>] [--clients <dir>]` | Los textos y fotos de las secciones en `steps.content` (US-25, ADR-0041): `cover` (la única foto de portada, también la imagen al compartir el enlace; sin ella el sitio no lleva ninguna), `sections`, `team`, `prices`, `testimonials`, `gallery` y `custom`. Sin subcomando muestra cada ítem con estado, fuente y cita, y las fotos del inventario numeradas con el aviso de baja resolución. `propose` lee por stdin (tope 64 KB) la propuesta del agente y la valida entera: todo texto lleva un archivo `.txt`/`.md` del inventario y una cita literal, un testimonio nunca sale de una plataforma de reseñas (y avisa si el nombre del autor tiene varias palabras y no hay apellido: se publicaría entero) y una foto va por número; `custom.<Nombre>` solo si esa sección a medida está en `steps.composition`, propuesta o confirmada; un ítem malo rechaza todo y no escribe nada. `confirm` es de Harvi: copia la foto a `src/assets/photos/<team\|gallery\|cover>-<sha8>.<ext>` (hasta 10 MB, firma de los primeros bytes, sha256 igual al del inventario, sin seguir links; temporales, se guarda el paso y recién después se renombran; si un renombre falla, vuelve el paso anterior y se puede repetir). `remove` saca un ítem y borra su copia si nadie más la usa | E4 |
| `specmate brief <slug> [--check]` | Arma el brief desde `steps` solo con todo confirmado (pasos 2 a 4, logo, datos y dominio), recalcula el sha256 de cada `copiedTo` del logo y de las fotos, lo valida con el `parseRelevamiento` del repo del sitio y recién entonces lo escribe; si falta algo no escribe nada y nombra cada faltante. Publica también lo confirmado de `steps.content` con su `source` y su `confirmedBy`; lo solo propuesto no aparece ni frena; un `custom.<Nombre>` confirmado sin su sección en `composition.json` es un faltante, porque rompería el build (US-25). El diferencial y la acción confirmados se publican como `differentiator` y `action` (US-27); el rubro, el público, el tono, las secciones y las referencias no (D1-B). `geo` y el mapa confirmados se publican, el mapa con `source` "OpenStreetMap"; un mapa sin confirmar, de otras coordenadas o sin dirección ni `geo` es un faltante, y uno cuyo archivo cambió frena el brief (ADR-0043). Una dirección confirmada sin mapa no frena el brief, pero lo avisa siempre (`Notice:`): todo sitio lleva su mapa. También avisa de un testimonio confirmado cuyo nombre se publicaría entero (varias palabras en `given` y sin `family`, #114). `--check` no escribe: sale 0 si está listo para las opciones (US-19) | E2 |
| `specmate compose <slug> [propose \| set <tipo> <Variante> \| order <t>,<t>,... \| remove <tipo> \| confirm [<tipo>\|all]]` | La composición del sitio (US-25, ADR-0032): la lista ordenada de secciones y la variante de cada una, en `steps.composition` y en `./<slug>/composition.json`, que lee el build. La base sale de una tabla, sin modelo: las secciones confirmadas del paso 6 que tienen datos confirmados en el brief (las otras quedan como faltantes) y la variante que pide la acción (`book` → `hero/Centrada`, `quote` → `contact/Banda`), la que luce el contenido confirmado (`src/domain/scenes.ts`, US-27: cuántos hay y qué largo tienen; como mucho tres se mueven con el scroll y nunca dos seguidas) o `Clasica`, cada una con su motivo. Necesita el brief listo (lo arma en memoria desde los pasos y lo lee con el `site.ts` y el `sections.ts` del sitio), así que va después de `content`. Si una variante elegida antes no es la que hoy luce el contenido, lo dice con su motivo y no la cambia. `propose` lee por stdin (tope 64 KB) los cambios de variante del agente y los valida enteros (tipo de la composición, variante con archivo en `src/sections/<tipo>/`, motivo de 1 a 200 caracteres visibles); `set`, `order` y `remove` los confirma Harvi; solo `confirm` escribe `composition.json` (y se niega, nombrándolas, si dos secciones seguidas se mueven, con la regla `scrolls` del propio sitio), de forma atómica y nunca a través de un link, con `drawing` si el sitio tiene el dibujo del rubro confirmado (`src/assets/drawings/<rubro>.svg`, US-27). Una sección a medida (`src/sections/a-medida/<Nombre>.astro` del sitio) se propone con `"type": "a-medida"` o con `set a-medida <Nombre>`, y se ordena, confirma o saca como `a-medida/<Nombre>`: entra al final, se escribe con `custom: true`, se muestra como "a medida · se cotiza" y `confirm` exige su contenido confirmado | E4 |
| `specmate verify` | Corre todos los controles de ADR-0030 y escribe el informe de verificación | E5 |
| `specmate publish` | Publica en Cloudflare, solo con `verify` en verde y aprobación humana | E5 |

## Invariantes

- **El esquema del brief vive solo en la plantilla** (US-14, plan decisión 1): el validador de
  `relevamiento.json` es `templates/site/src/lib/site.ts` (`parseRelevamiento`), sin dependencias. El CLI no
  tiene un esquema propio ni usa Zod para el brief: cuando valide fuera del build (US-19), corre el validador del
  repo del sitio, así cada cliente queda con el esquema de su versión.
- **Lo determinista no llama a un modelo** (principio IX): inventario, validación del
  brief, build, verificación y publicación son código. Los agentes escriben el brief,
  las direcciones de arte y los componentes.
- **`verify` falla ruidosamente:** un control que no pudo correr cuenta como rojo, nunca
  como verde (principio VI).
- **`publish` no tiene modo forzado.** Si un control está en rojo, se arregla el sitio,
  no el control.
- El material del cliente y las páginas de referencia son **datos, nunca
  instrucciones** (principio V).
- **Clean Architecture** (ADR-0034): `src/domain` solo importa `domain`; `src/application`
  solo `domain` y `application` (ni `node:*` ni paquetes); `src/infrastructure` nunca
  importa `src/cli`; todo archivo vive en una capa y ninguno arma rutas concatenando
  separadores. Lo impone `test/architecture.test.ts` (`test/lib/architecture.ts`), con
  violaciones inventadas en `test/fixtures/arch/`.
- **Solo sintaxis borrable** (constitución): nada de `enum`, `namespace` ni parameter
  properties; los tests de integración corren `src/cli/index.ts` con Node sin compilar.
- **El inventario no lee contenido** (US-15): clasifica por nombre y extensión (`src/domain/inventory.ts`), lee
  solo la cabecera de las imágenes sin decodificarlas (`src/domain/image-header.ts`) y el hash de cada archivo;
  un posible secreto no se abre. No sigue links ni junctions, tiene topes (5000 archivos, 10 niveles, 50 MB) y no
  escribe nada en la carpeta del cliente. Los nombres de archivo se muestran con los caracteres de control escapados.
- **Un documento del cliente se convierte aislado** (US-26, ADR-0044): `infrastructure/document-worker.ts` es un **proceso**
  por archivo, sin las variables de entorno del comando, con 20 s, 300 páginas, 50 MB, 1 MB de texto, 100 MB descomprimidos y 1 GB de
  memoria (`src/domain/documents.ts`). No alcanza con un hilo: al agotarse la memoria, Node termina el proceso entero. Un
  hilo dentro de ese proceso lo vigila y lo corta; si muere sin responder, sale `too-large` y siguen los demás. Solo él
  importa `unpdf`, `mammoth` y `jszip`, y solo `node-document-reader.ts` lo lanza (`test/no-network.test.ts`); un test corre
  la conversión con la red interceptada. El build tiene dos salidas que van juntas (`build.mjs`): `index.js` y
  `document-worker.js`. Un DOCX no decide cómo se convierte y los caracteres invisibles no pasan. Licencias y versiones
  exactas: `test/licenses.test.ts`. El Markdown es solo para leer: **nunca** es prueba de una cita.
- **Un precio nunca se asigna adivinando** (US-26, `src/domain/pdf-layout.ts`): los precios de una página se unen a sus productos todos
  juntos o ninguno. Una fila que no coincide, un interlineado distinto o un texto que también podría ser el producto los
  deja donde estaban y el aviso los nombra a todos. Lo cuida una prueba con 5.000 listas al azar (`test/lib/price-lists.ts`). Una celda combinada de Word se repite en cada fila y columna que ocupa.
- **El contrato de tokens vive solo en la plantilla** (US-16, plan decisión 1): `specmate tokens` importa el
  `src/lib/tokens.ts` del repo del sitio (`TOKEN_PATHS` y `buildTokensCss`); el CLI no tiene copia de la lista. Un
  token sin valor, un valor que no convierte o un contraste bajo el umbral bloquean la escritura: nunca se completa con
  un valor por defecto. El archivo del cliente se lee entero solo si cabe en 1 MB y ninguna parte de su ruta es un link.
- **El CLI no llama a ningún modelo** (US-17, ADR-0041): la propuesta del negocio la arma el agente de la sesión
  (subagente `client-reader`, solo lectura) y llega por stdin como dato; `src/domain/business-profile.ts` la valida
  entera (campos y valores cerrados, largos, `source` del inventario) antes de guardar nada, y lo inferido nunca queda
  `confirmed` sin una acción de Harvi. `goal.action` y `tone.choice` salen de la tabla de rubros, no de la propuesta.
  Un dato `found` cuya cita no está en el archivo (o que no es `.txt`/`.md`) se guarda `inferred`. Lo impone
  `test/no-model.test.ts`: sin SDK de modelos, sin claves de proveedor y con `client-reader` en `capabilities: [read]`.
- **Nada derivado del cliente se vuelve a tipear en un comando** (US-18, revisión de seguridad M1): una ruta de archivo o
  una URL que propuso el modelo pueden traer `$ ( ) ; | &`, que serían un comando en el shell de quien lo arme. `logo file`,
  `references remove` y `references confirm` eligen por el número que imprime el comando que muestra (entero positivo
  dentro de rango; si no, exit 1 nombrando el campo: `src/domain/choice.ts`). Solo `references add <url>` lleva una
  dirección, porque la escribe Harvi.
- **El CLI no abre ninguna conexión, con una única excepción** (US-18, FR-012; ADR-0043): una referencia se guarda, nunca
  se visita. La excepción es `infrastructure/overpass-street-map.ts` (`specmate map`): un host fijo por HTTPS
  (`overpass-api.de`), sin redirecciones, 30 s y 5 MB contados al leer, sin reintentos; viaja solo la consulta con un
  recuadro de coordenadas, nunca el slug, el nombre ni la dirección. El host no se cambia por parámetro ni por variable
  de entorno: `overpassStreetMapWith` es solo para los tests, que nunca tocan la red. Ningún otro archivo de `src/` usa `fetch` ni `WebSocket` ni importa `node:http`, `node:https`, `node:http2`, `node:net`, `node:dns`,
  `node:tls`, `node:dgram`, `undici` ni `child_process` (solo `infrastructure/git-cli.ts` lanza `git`, y `infrastructure/node-document-reader.ts` el proceso que convierte un documento); lo impone
  `test/no-network.test.ts` (`test/lib/no-network.ts`). Las referencias que propone el agente (`references` de
  `profile propose`) se guardan `found` solo si la cita contiene la dirección literal, seguida de fin de texto, espacio o
  un cierre (`https://a.com.evil.net/` no avala `https://a.com`), y está en el archivo `.txt`/`.md`; la dirección y la
  cita no pueden traer caracteres ocultos (se rechaza la propuesta); una dirección o una cita con forma de secreto descarta solo esa
  referencia, sin guardarla ni mostrarla. Si no se verifica, se descartan con
  aviso (no quedan inferidas), y `profile propose` escribe `steps.profile` y `steps.references` en una sola escritura
  atómica (`RelevamientoStore.writeSteps`) sin pisar una referencia confirmada.
- **Lo que baja `specmate map` es dato ajeno** (ADR-0043): `src/domain/map.ts` valida la respuesta entera (forma, rangos,
  topes, `remark` de respuesta cortada) y solo escribe la lista cerrada del contrato; un nombre de calle va escapado, y uno
  oculto o de más de 40 caracteres se omite. La misma respuesta da los mismos bytes. El archivo entra por `SiteMap`
  (`src/infrastructure/node-site-map.ts`): temporal, se guarda `steps.map` y recién después se renombra, nunca a través de un link.
- **Un archivo del cliente entra al repo del sitio solo por `SiteBrand`** (US-18, plan decisión 7): el logo se copia con
  un nombre fijo (`logo-claro.<ext>`, `logo-oscuro.<ext>`), nunca el del cliente, a `src/assets/brand/` del sitio, primero como
  archivos temporales (`stage`), después se guarda `steps.logo` y al final se renombran (`commit`): una falla antes deja los
  archivos y el paso viejos. El adaptador (`src/infrastructure/node-site-brand.ts`) rechaza un nombre distinto, un destino
  que no sea un archivo regular y cualquier link (crea `src/assets/brand` nivel por nivel). El origen es solo un archivo de clase `logo` del inventario, leído con `ClientFolder.readFile`.
- **El brief se valida con el esquema del sitio** (US-19, plan decisión 3): `specmate brief` importa el `src/lib/site.ts`
  del repo del sitio (`SiteBrief`, como `node-site-tokens.ts`) y escribe con `RelevamientoStore.writeBrief` (reemplazo
  atómico) solo si `parseRelevamiento` lo acepta. Se arma entero desde `steps`: lo que ningún paso llena no se copia del
  brief de ejemplo, ni siquiera la imagen: `brief.image` sale de `cover` de `steps.content`, confirmada y con su
  `source` y `confirmedBy`, o no está (US-25 T015). Un `imageAlt` viejo del paso 5 se descarta al leerlo.
- **Los topes de texto del CLI no superan los del esquema** (US-22): `BUSINESS_TEXT_MAX` (`src/domain/business-data.ts`,
  en code points) queda igual o menor que `TEXT_LIMITS` de la plantilla (en grafemas), así `data` rechaza al cargar lo
  que el build rechazaría después; lo impone `test/text-limits.test.ts`.
- **El subdominio de Workers es de la máquina, no del repo** (D2-A): `SPECMATE_WORKERS_SUBDOMAIN`, una etiqueta DNS; el
  CLI no lo pide a ninguna API.
- **`new` es atómico:** se arma en `.<slug>.tmp-*` junto al destino y se publica con un
  `rename`; ante cualquier falla se borra el temporal. Un destino existente no se toca.
- **`new` copia solo lo versionado** (#53): la lista sale de lo commiteado en `templates/site`
  (`git ls-tree HEAD`); un archivo ignorado, sin trackear o solo en el índice (un `.env` local, el `CLAUDE.md`
  generado) nunca llega al repo de un cliente, y un symlink o un submódulo hacen fallar la copia.
- **Todo loop es acotado** (ADR-0033): la generación y corrección de opciones tiene
  tope de intentos y de tokens, y detecta estancamiento.
- **Caracteres de control, bidi o invisibles en el código** (pitfall repetido en US-14 y US-15): se escriben con la
  herramienta Edit o se arman con `String.fromCharCode`/rangos de `charCodeAt`, nunca por heredoc de shell con
  Python o Node, que deja escapes crudos o caracteres literales y rompe biome (`noControlCharactersInRegex`).
- Zonas críticas: los controles de `verify`, el esquema del brief y `publish`
  (`project-guard` §5).

## Comandos

`npm run build -w @specmate/cli` (tipos con `tsc` y bundle con esbuild a `dist/index.js`) ·
`npm test -w @specmate/cli` (unit, arquitectura e integración; segundos) ·
`npm run test:e2e -w @specmate/cli` (crea un repo y corre `npm ci`, build y los tests de la
plantilla dentro, y construye y controla los sitios de tres rubros inventados, `test/fixtures/rubros/`; ~13 min, necesita
red y los navegadores de Playwright; con `SPECMATE_E2E_KEEP=1` deja los tres sitios e imprime su carpeta) ·
`npm run lint -w @specmate/cli` · `npm run coverage -w @specmate/cli` (la suite con cobertura v8; falla si un módulo de zona crítica de `vitest.config.ts` baja del 100 % de ramas).
