# Plan de implementación: US-18, secciones, logo y referencias

**Rama**: `070-secciones-logo-referencias` | **Fecha**: 2026-11-25 | **Spec**: [spec.md](./spec.md) (aprobada 2026-11-25) | **Plan**: aprobado (2026-11-26, Andy: "sí, dale")
**Artefactos**: este plan, con la forma de cada paso guardado abajo. Sin `research.md` ni `contracts/`: la interfaz son
los comandos y la forma de `steps.*`, descritos acá. `quickstart.md`: no; los AC `manual` se corren con la skill.

## Resumen

Tres comandos nuevos del CLI guardan los pasos 6, 7 y 10 en `steps.sections`, `steps.logo` y `steps.references` de
`relevamiento.json`. Las secciones salen de dos tablas (rubro → tipos y tipo → material). El logo se resuelve con un
archivo del inventario, que se copia a `src/assets/brand/` del sitio, o con un logotipo tipográfico o "se cotiza
aparte". Las referencias las carga Harvi o las propone el `client-reader` con la cita verificada. El brief no se
escribe (D2-A). El CLI no llama a ningún modelo (ADR-0041).

## Contexto técnico

`packages/cli`, TypeScript estricto, solo sintaxis borrable · Clean Architecture (ADR-0034): `application` no importa
`node:fs` (`test/architecture.test.ts`) · vitest e integración con `src/cli/index.ts` sin compilar · **sin
dependencias nuevas** · Windows primero. Se reusa lo de US-16 y US-17: `RelevamientoStore.readStep/writeStep`
(escritura atómica), `ClientFolder.readFile` (sin links, sin hardlinks, con tope), `filesOfKind`, `quoteIn`,
`textProblem`, `resolveClientAndSite` y el patrón `confirmed(value, by, delegated)` de `business-profile.ts`.
**Impacto en tokens (principio IX):** el CLI no consume; la propuesta de referencias va dentro de la misma lectura del
`client-reader` de US-17 (~1k tokens de salida más, sin lectura extra).

## Constitution Check (pasa)

I ✅ sin dependencias · IV ✅ rojo primero, una prueba por regla · V ✅ el texto del cliente lo lee solo el subagente de
US-17; un link propuesto que no aparece literal en su cita se descarta · IX ✅ CLI sin modelo; secciones por tabla ·
XI ✅ nada queda confirmado sin Harvi; ninguna sección se llena ni se da por completa sin material; el logo no se
dibuja · XII ✅ clientes inventados en `os.tmpdir()`; la tabla elige entre tipos genéricos. **Zona crítica (§5): no**
(ver decisión 1). Revisión **`security`** antes del PR: copia de un archivo del cliente al repo del sitio y texto del
cliente leído por un modelo (D5-B). **RFC: no.**

## Comandos

```
specmate sections <slug> [--clients <dir>]           muestra la sugerencia del rubro y, por sección, qué hay y qué falta
specmate sections <slug> confirm <tipo>...           confirma una o más secciones (sugeridas o del catálogo), en ese orden
specmate sections <slug> remove <tipo>               quita una sección confirmada
specmate sections <slug> order <tipo>,<tipo>,...     reordena las confirmadas (la lista debe ser exactamente las confirmadas)
specmate sections <slug> pick                        "no sé, elegí vos": confirma toda la sugerencia, marcada como delegada

specmate logo <slug> [--clients <dir>]               muestra los archivos de clase logo, o las dos salidas sin archivo
specmate logo <slug> file <ruta> --alt <texto> [--dark <ruta>] [--clients <dir>]
specmate logo <slug> wordmark <texto>                logotipo tipográfico con ese texto
specmate logo <slug> quote                           "se cotiza aparte"

specmate references <slug>                           lista las referencias (sin ninguna, no es falta)
specmate references <slug> add <url> like|dislike [--note <texto>]
specmate references <slug> remove <url>
specmate references <slug> confirm <url>             confirma una propuesta por el client-reader
```

- Carpeta del cliente y sitio: los de `profile` (`--clients` o `SPECMATE_CLIENTS_DIR`; sitio en `<cwd>/<slug>`).
  `--clients` solo hace falta para mostrar secciones o logo y para `logo file`, que leen la carpeta del cliente.
- **Volver a un paso anterior** no es un comando: es correr el comando de ese paso otra vez (FR-004). La conversación
  la lleva la skill `relevamiento`.
- Salidas: 0 hecho · 1 falló (el valor no vale, nombrando el campo; nada cambia) · 2 uso incorrecto. Todo texto
  guardado se muestra con los caracteres de control escapados (FR-013).

## Decisiones (para el gate)

1. **D7-B ya está en el esquema: corregir la spec.** `parseLogo` (`templates/site/src/lib/site.ts:376-384`) ya acepta
   `source` y `confirmedBy`. `confirmed()` (`:137-144`) exige `source`, y un logo sin `confirmedBy` no se publica.
   Lo prueba `test/site.test.mjs:437-480`. La premisa de la spec ("el logo es la excepción dentro del brief") es falsa.
   Además, con D2-A esta historia no escribe el brief. Propuesta: **US-18 no toca el esquema ni la zona crítica**.
   - FR-008 dice que `steps.logo` guarda la fuente y la confirmación que US-19 lleva a `brief.logo`.
   - AC-14 pasa a ser un test de contrato. `logoForBrief(steps.logo)` arma `{light, dark?, alt, source, confirmedBy}`,
     y ese resultado, con los archivos copiados, pasa el `parseRelevamiento` de la plantilla, importado como hace
     `node-site-tokens.ts`.
   - Se quita la línea `zona_critica` del encabezado.
   La ruta sigue SDD (spec ya aprobada). Es un cambio a una spec aprobada: **lo aplico solo si lo aprobás**.
2. **Catálogo de secciones** (ADR-0032 punto 4), ids en inglés: `hero`, `services`, `about`, `team`, `gallery`,
   `prices`, `hours`, `location`, `testimonials`, `faq`, `contact`.
3. **Tabla rubro → secciones** (D1-A): columna `sections` nueva en `CategoryRow` de `CATEGORIES`
   (`business-profile.ts:19-37`), con el orden sugerido. Las 16 filas se fijan con un test tabular. `other:` y sin
   rubro confirmado: sin sugerencia, Harvi elige del catálogo (AC-2).
4. **Tabla tipo → material** (D1-A, FR-003), en `src/domain/sections.ts`. Por tipo: clases del inventario que lo
   respaldan y, para los que el inventario no distingue por clase, un patrón de nombre de archivo:

   | Tipo | Material | Patrón de nombre |
   |---|---|---|
   | hero | `photo` o `logo` | — |
   | services | `text` o `prices` | — |
   | about | `text` | — |
   | team | `photo` o `text` | `equipo\|team\|staff` |
   | gallery | `photo` | — |
   | prices | `prices` | — |
   | testimonials | `text` | `testimonio\|opinion\|reseña\|resena` |
   | faq | `text` | `faq\|preguntas` |
   | hours, location, contact | datos del negocio | — (se muestra "lo trae el paso de datos", supuesto 4) |

   Las secciones con patrón dependen del material del cliente: sin un archivo que coincida quedan en **falta**, aunque
   haya otros textos (FR-006, AC-1 "sin textos de equipo").
5. **`steps.sections`**:
   ```json
   { "version": 1, "category": "peluqueria",
     "sections": [ { "type": "gallery", "missing": [], "files": ["fotos/local-1.jpg"],
                     "confirmedBy": "Harvi, specmate sections confirm, 2026-11-25", "delegated": false } ] }
   ```
   - El orden es el del arreglo. Solo se guardan las confirmadas, porque la sugerencia y su material se calculan al
     mostrar: la sugerencia de la tabla se muestra como **inferí**, el material encontrado como **encontré** y lo que
     falta como **falta**.
   - `missing` y `files` se fijan al confirmar (FR-005).
   - `category` es el rubro con el que se confirmó. Si `steps.profile` tiene otro, al mostrar se avisa que el rubro
     nuevo sugiere otras secciones y no se borra nada (FR-004, AC-4).
6. **`steps.logo`** (D3-A, D4-A):
   ```json
   { "version": 1, "resolution": "file",
     "light": { "source": "logos/logo.svg", "sha256": "…", "copiedTo": "src/assets/brand/logo-claro.svg" },
     "alt": "Logo de Peluquería Ana", "confirmedBy": "Harvi, specmate logo file, 2026-11-25" }
   { "version": 1, "resolution": "wordmark", "text": "Peluquería Ana", "confirmedBy": "…" }
   { "version": 1, "resolution": "quote", "confirmedBy": "…" }
   ```
   - Sin `steps.logo`, el paso 7 está **pendiente**. `logo` lo muestra así y ofrece las salidas que correspondan.
     `isLogoResolved(step)` queda exportado para que US-19 no arme el brief sin él (AC-9). El build no cambia
     (spec 008 FR-006).
   - `wordmark`: texto de hasta 60 caracteres, validado con `textProblem`. Nada se dibuja ni se escribe en el brief.
   - Elegir otra resolución reemplaza la anterior. No se borra un archivo ya copiado: queda en el repo del sitio
     hasta que US-19 arme el brief.
7. **Copia del logo** (FR-008). Puerto nuevo `SiteBrand.write(siteDir, name, bytes)` con adaptador en
   `infrastructure/`: archivo temporal con `wx` y después `rename`, como `writeStep`.
   - **Origen:** solo una ruta de clase `logo` presente en el inventario. Se lee con `ClientFolder.readFile`, con tope
     de 5 MB, y su `sha256` tiene que coincidir con el del inventario; si no, falla con "el archivo cambió desde el
     inventario: corré `specmate inventory`".
   - **Formato:** extensión `svg`, `png`, `jpg`, `jpeg` o `webp` (el `LOGO_FILE` de la plantilla), más la firma de los
     primeros bytes (PNG, JPEG o RIFF/WEBP; para SVG, `<svg` o `<?xml` tras espacios o BOM). `.ai`, `.psd`, `.pdf` u
     otra cosa: falla nombrando `light` o `dark` (AC-8).
   - **Destino:** el nombre es fijo, `logo-claro.<ext>` y `logo-oscuro.<ext>`, nunca el del cliente. Así ninguna ruta
     del cliente decide dónde se escribe. Se valida todo antes de escribir: si falla el oscuro, no se copia el claro.
8. **`steps.references`** (D5-B):
   ```json
   { "version": 1,
     "items": [ { "url": "https://ejemplo.com/", "opinion": "like", "note": "…", "state": "confirmed",
                  "confirmedBy": "Harvi, specmate references add, 2026-11-25" },
                { "url": "https://otro.com/", "opinion": "dislike", "state": "found",
                  "source": "textos/ideas.txt", "quote": "no me gusta https://otro.com/ porque…" } ] }
   ```
   - **Validación (FR-012):** se parsea con `new URL`. Solo `http:` o `https:`, sin usuario ni clave, con host, hasta
     500 caracteres. Se guarda el `href` normalizado, y la misma dirección dos veces queda una sola, con la última
     opinión de Harvi. `opinion`: `like` o `dislike`. `note`: hasta 200 caracteres, validada con `textProblem`.
   - **Red:** un test de arquitectura falla si `src/` usa `fetch`, `node:http`, `node:https`, `node:net` o
     `node:dns` (AC-13).
9. **Propuesta de referencias** (D5-B). La salida del `client-reader` suma una clave opcional
   `"references": [{ "url", "opinion"?, "source", "quote" }]` (hasta 20). `parseProposal` la admite.
   - **Cita:** tiene que contener la `url` literal y verificarse en el archivo con `quoteIn`. Si no se verifica, la
     referencia **se descarta con un aviso**, no queda como inferida: un link que no está en el texto es inventado.
   - **Escritura:** `profile propose` escribe `steps.profile` y `steps.references` en una sola escritura atómica, con
     un método nuevo `writeSteps(siteDir, {…})` del store. Solo agrega referencias en estado `found` y nunca pisa una
     ya confirmada.
   - **Rol y skill:** se actualizan el rol `client-reader` y la skill `relevamiento`.
10. **Skill `relevamiento`**: suma los pasos 6, 7 y 10 a la conversación, con los comandos de arriba y el orden de
   ADR-0031. El paso 5 sigue sin construir (US-19).

## Estructura

| Archivo | Cambio |
|---|---|
| `packages/cli/src/domain/sections.ts` | Catálogo, tabla tipo → material, cálculo de qué hay y qué falta, confirmar, quitar, ordenar, delegar |
| `packages/cli/src/domain/business-profile.ts` | Columna `sections` en `CATEGORIES`; `parseProposal` admite `references` |
| `packages/cli/src/domain/logo.ts` | Validar resolución, formato y firma; `isLogoResolved`; `logoForBrief` |
| `packages/cli/src/domain/references.ts` | Validar URL, opinión y nota; fusionar; propuestas con cita |
| `packages/cli/src/application/{sections,logo,references}-step.ts` | Casos de uso: mostrar y cambiar cada paso |
| `packages/cli/src/application/business-profile-step.ts` | `proposeProfile` escribe también las referencias propuestas |
| `packages/cli/src/application/ports.ts` | `StepName` suma `sections`, `logo`, `references`; `writeSteps`; puerto `SiteBrand` |
| `packages/cli/src/infrastructure/node-relevamiento-store.ts`, `node-site-brand.ts` | `writeSteps` atómico; escritura del logo |
| `packages/cli/src/cli/main.ts`, `index.ts` | Comandos, ayuda y composición |
| `packages/cli/AGENTS.md` | Filas de los tres comandos; invariante "sin red" |
| `.agents/roles/client-reader.md`, `.agents/skills/relevamiento/SKILL.md` | Referencias en la propuesta; pasos 6, 7 y 10. `.claude/` se regenera con `tools/project.mjs` |
| `packages/cli/test/**` | Unit por dominio, integración por comando, contrato del logo con la plantilla, arquitectura sin red |

## Orden test-first y unidades

| # | Unidad | Rojo primero | Cubre |
|---|---|---|---|
| U1 | Tablas | 16 filas rubro → secciones; `other:` sin sugerencia; material por tipo con y sin patrón | FR-002, FR-003 · AC-2 |
| U2 | Paso de secciones | Qué hay y qué falta sobre carpeta inventada; confirmar sin material registra la falta; `pick` delegada; cambio de rubro conserva y avisa; `order` con lista distinta falla | FR-001, FR-004 a FR-006 · AC-1 a AC-4 |
| U3 | Paso del logo | Archivo copiado a `src/assets/brand/` y confirmado; sin logo ofrece las dos salidas y queda pendiente; `wordmark` y `quote` confirmados; formato, firma, sha256 distinto o ruta fuera del inventario fallan sin cambiar nada; contrato `logoForBrief` con `parseRelevamiento` | FR-007 a FR-010 · AC-5 a AC-9, AC-14 |
| U4 | Paso de referencias | Sin referencias no hay aviso; `like`/`dislike` guardadas; `javascript:`, `user:clave@`, opinión, largo y campo de más fallan nombrando el campo; duplicada gana la última; arquitectura sin red | FR-011 a FR-013 · AC-10 a AC-13 |
| U5 | Referencias propuestas | Cita con la URL → `found`; cita sin la URL o no verificada → descartada con aviso; no pisa una confirmada; escritura atómica de los dos pasos | FR-011 (D5-B) |
| U6 | Rol, skill y ayuda | Proyección regenerada (`node tools/project.mjs claude --check`); la skill nombra los comandos | AC manual |

Por cada comando existente que se toca (`profile propose`, `--help`), un test que fija su comportamiento anterior.

**Quién escribe:** el lead, inline y en orden (U1 → U5 comparten `ports.ts`, `main.ts` e `index.ts`, así que no hay
unidades disjuntas para escritores en paralelo). Commits por unidad. **U3 va en un commit propio**: es lo que la
revisión de seguridad toma solo. Después corren **`security`** (nivel máximo) sobre U3 y U5 como verificador
independiente, y la suite entera una vez.

**Entrega:** ~1.200 líneas previstas, más de 400 → `ask-on-risk`: antes del primer PR te pregunto si va como cadena
de PR o como uno solo.

**Estimación:** M · ~200k tok · ~7 h (se mantiene).

## Riesgos abiertos

- **Un archivo del cliente entra al repo del sitio.** Lo acotan el nombre fijo, la firma, el tope, el sha256 del
  inventario y la lectura sin links. Un SVG con script lo rasteriza la plantilla (#66), pero lo revisa `security`.
- **Patrones de nombre para equipo, testimonios y preguntas:** un archivo mal nombrado deja la sección en falta
  aunque el material exista. Harvi la confirma igual, con su falta registrada. Es el costo de no leer contenido en
  el CLI.
- **Numeración:** la carpeta es `specs/012-…` y la rama `070-…`, como en 011 (`069-…`). Se mantiene.
- **Pendiente fuera del plan:** el ticket de US-19 (#71) tiene que depender de US-18 y decir que arma el brief desde
  `steps`, usando `isLogoResolved` y `logoForBrief`.
