---
id: US-18 (#70)
titulo: Proponer secciones según el material, fijar el logo y registrar referencias para llegar a las opciones sin huecos
estado: aprobada          # borrador | aprobada | en curso | hecha | bloqueada | descartada
origen: https://github.com/amiretti/SpecMate/issues/70
analisis: no existe analysis.md; la spec parte del issue, ADR-0031 (pasos 6, 7 y 10), ADR-0032, ADR-0040, ADR-0041 y las specs 008 a 011
depende_de: [US-17]
revisa: developer (gate de spec). Las siete decisiones de §7 quedaron cerradas el 2026-11-25; D5-B suma un revisor `security` (texto del cliente leído por un modelo)
zona_critica: no. D7-B ya está en el esquema (`parseLogo`, #66) y con D2-A esta historia no escribe el brief (corrección aprobada en el gate de plan, 2026-11-26)
estimacion: M · ~200k tok · ~7 h
---

# Secciones, logo y referencias

## §1 Fuentes

| Fuente | Qué impone |
|---|---|
| Issue #70 (épica E2, #20) | Historia: "Como dueño de Harvi, quiero que el relevamiento proponga secciones según el material y fije el logo, para llegar a las opciones sin huecos." |
| Issue #70, AC-1 | "Sugiere secciones según el material disponible y lista qué hay y qué falta para cada una." |
| Issue #70, AC-2 | "El logo es obligatorio: si no hay, se propone un logotipo tipográfico o se cotiza aparte (ADR-0031)." |
| Issue #70, AC-3 | "Las referencias (sitios que le gustan y que no) son opcionales y quedan en el brief." |
| ADR-0031 pasos 6, 7 y 10 | Paso 6: "secciones sugeridas por rubro y lista de qué hay y qué falta", se detecta en el inventario · Paso 7: logo "obligatorio. Si no hay, un logotipo tipográfico simple o se cotiza aparte" · Paso 10: referencias (opcional), "sitios que le gustan y que no", se detectan como "links en la carpeta" · punto 2: "no sé, elegí vos" y volver a un paso anterior · punto 6: todo queda en `relevamiento.json`, con la fuente de cada dato |
| ADR-0032 punto 4 | Tipos de sección de la biblioteca: portada, servicios, sobre nosotros, equipo, galería, precios, horarios, ubicación, testimonios, preguntas frecuentes y contacto |
| ADR-0040 punto 4 | El brief admite secciones de contenido libre con fuente y confirmación, y el logo en versión clara y oscura · punto 1: sin Places, los datos de Maps se cargan a mano |
| ADR-0041 | El CLI nunca llama a un modelo; lo que sale de una tabla no usa modelo; el CLI valida y guarda como **inferido**; un dato inferido llega al brief solo cuando Harvi lo confirma |
| Spec 008 (esquema del brief) | FR-006: el logo y las secciones de contenido libre son opcionales · FR-008: el logo es una ruta dentro del repo, con texto alternativo |
| Specs 009, 010 y 011 | Dejan para US-18: elegir el logo y copiar archivos al repo del sitio, las referencias online, y (011 §4 y §6) decidir si el rubro, la acción y el tono pasan al brief |
| Constitución V, IX, XI y XII | El texto del cliente es dato; el CLI es determinista; nada se publica sin fuente ni confirmación, y ningún logo ni testimonio se inventa; el rubro elige entre opciones genéricas y los tests usan clientes inventados |

## §2 Valor y criterios de éxito

**Para** el dueño de Harvi **que** ya inventarió la carpeta y confirmó el negocio, **esto cambia** que llega al momento de
generar las opciones sabiendo qué secciones tiene material y cuáles no, con el logo resuelto y las referencias
registradas si las hay, sin descubrir un hueco recién al construir.

- **SC-001**: Sobre una carpeta inventada con rubro confirmado, cada sección sugerida muestra qué hay (con los archivos del inventario) y qué falta, y ninguna sección sin material se da por completa.
- **SC-002**: El paso del logo no se cierra sin una de las resoluciones que la spec admite (archivo, logotipo tipográfico o "se cotiza aparte"); una elección inválida se rechaza nombrando el campo y no cambia nada guardado.
- **SC-003**: Un relevamiento sin referencias llega igual a las opciones; con referencias, cada una guarda su dirección y si le gusta o no.
- **SC-004**: Ninguna sección, logo ni referencia queda como confirmado sin una acción de Harvi (principio XI).

## §3 Requisitos funcionales

- **FR-001**: El sistema DEBE guardar los pasos 6 (secciones), 7 (logo) y 10 (referencias) en el estado de los pasos de `relevamiento.json`, con cada campo en uno de los estados de US-17: **falta**, **encontré**, **inferí** o **confirmado**.
- **FR-002**: El sistema DEBE sugerir secciones a partir del rubro confirmado en el paso 2 (`steps.profile`), eligiendo tipos del catálogo cerrado de ADR-0032 punto 4. Para el rubro "otro" o sin rubro no hay sugerencia y Harvi elige del catálogo. La sugerencia sale de una tabla del CLI, rubro → tipos de sección, sin modelo (D1-A).
- **FR-003**: Para cada sección sugerida o elegida, el sistema DEBE listar **qué hay** (con los archivos del inventario que lo respaldan) y **qué falta**, según el material que cada tipo de sección necesita. El material que no sale del inventario sino de los datos del negocio (horarios, ubicación, contacto) lo trae el paso 5 y se muestra aparte como "lo trae el paso de datos", no como falta (§6, supuesto 4). El mapa de tipo de sección a material requerido sale de una tabla del CLI, sin modelo (D1).
- **FR-004**: Harvi DEBE poder aceptar, quitar o sumar secciones del catálogo, responder **"no sé, elegí vos"** (toma la sugerencia y queda confirmada con la marca de delegada) y volver a un paso anterior. Cambiar el rubro NO DEBE borrar secciones ya confirmadas: se conservan y el sistema avisa que la sugerencia del rubro nuevo es otra.
- **FR-005**: Confirmar una sección DEBE registrar el tipo, su orden y lo que falta. Se guarda solo en `steps`; el brief no se escribe en esta historia, salvo la copia del archivo de logo al repo del sitio (D2-A).
- **FR-006**: El sistema NO DEBE dar por completa una sección sin su material ni inventar contenido para llenarla. Las secciones que dependen de material del propio cliente (testimonios, equipo, precios, galería) sin ese material quedan en **falta**; Harvi puede dejarlas con su falta registrada o quitarlas (principio XI).
- **FR-007**: El logo es obligatorio: el paso 7 DEBE terminar con una de tres resoluciones: un archivo de logo del cliente, un logotipo tipográfico o "se cotiza aparte". Sin logo en el inventario, el sistema DEBE proponer las dos últimas y no avanzar hasta que Harvi elija una.
- **FR-008**: Con un archivo de logo, el sistema DEBE dejar elegir uno entre los de clase `logo` del inventario (más, opcional, otro para fondo oscuro), pedir el texto alternativo, validar el formato que la plantilla acepta (SVG, PNG, JPEG o WebP) y copiarlo al repo del sitio dentro de `src/assets/brand/`. Un archivo de otro formato, o una ruta que sale del repo, DEBE rechazarse nombrando el campo y sin cambiar nada. `steps.logo` guarda la fuente (el archivo del inventario) y quién lo confirmó, que US-19 lleva a `brief.logo` como `source` y `confirmedBy`; el esquema ya los admite (`parseLogo`, #66) (D7-B).
- **FR-009**: Si Harvi elige el logotipo tipográfico o "se cotiza aparte", el sistema DEBE registrar la elección como confirmada por Harvi. El sistema NO DEBE calcular ni emitir una cotización (§4). Ambas quedan solo en `steps.logo`: la elección y, para el logotipo tipográfico, el texto (el nombre del negocio); no se genera ningún archivo ni se escribe en el brief (D3-A).
- **FR-010**: El sistema DEBE decidir si el relevamiento puede cerrarse con el logo sin resolver. El paso 7 no se cierra sin una de las tres resoluciones (archivo, logotipo tipográfico o "se cotiza aparte"); el build de la plantilla sigue sin exigir logo (spec 008 FR-006) (D4-A).
- **FR-011**: Las referencias son opcionales: un relevamiento sin ninguna es válido y no produce error ni aviso de falta. Cada referencia tiene una dirección y una opinión (**le gusta** o **no le gusta**), más una nota corta opcional. Viven en `steps.references` de `relevamiento.json`, nunca se publican, con forma `{dirección, opinión, nota?}`; las carga Harvi y el agente de lectura propone las que encuentre en los textos de la carpeta, con la cita verificada de US-17 (D5-B).
- **FR-012**: El sistema DEBE validar cada referencia antes de guardar nada: solo campos conocidos, dirección `http` o `https` válida y de largo máximo, sin credenciales embebidas, opinión del conjunto cerrado, nota de largo máximo. Una referencia inválida DEBE rechazarse nombrando el campo, sin cambiar lo guardado. El sistema NUNCA visita la dirección.
- **FR-013**: El texto de los archivos, de las referencias y de las notas es dato: ningún texto cambia el comportamiento del sistema, y los textos guardados se muestran en la terminal con los caracteres de control escapados (US-17 FR-010).
- **FR-014**: US-18 lee el rubro, la acción y el tono ya guardados, pero el sistema DEBE definir si los lleva al brief. Pasan al brief en US-19, que arma el brief desde `steps` con todo confirmado (D6-B).

**Entidades clave:**
- **Tabla de secciones por rubro**: por rubro, los tipos de sección sugeridos y su orden; se arma junto a la tabla de rubros de US-17 (`CATEGORIES`).
- **Tabla de material por tipo de sección**: por tipo del catálogo, qué clases del inventario o datos del negocio necesita.
- **Resolución del logo**: archivo, logotipo tipográfico o "se cotiza aparte", con quién la confirmó.
- **Referencia**: dirección, opinión (le gusta o no) y nota corta opcional.

## §4 Fuera de alcance

- Escribir el contenido de las secciones y sus variantes visuales: lo primero es generación de contenido; lo segundo, la biblioteca de secciones (ADR-0032 punto 4, E4).
- Secciones a medida, fuera del catálogo, y su cotización (ADR-0032 punto 5, "Algo que la biblioteca no tiene").
- Calcular, emitir o cobrar la cotización del logo: "se cotiza aparte" registra la decisión, no el importe.
- Diseñar un logo a medida, vectorizar, o generarlo con un modelo.
- Extraer el logo de un manual de marca en PDF.
- Leer, visitar o analizar el sitio de una referencia, y Google Maps (Places está fuera del MVP, ADR-0040).
- Paletas y tipografías derivadas del logo (pasos 8 y 9; ADR-0032 las decide el sistema).
- Confirmar los datos del negocio, el dominio y armar el brief (US-19).

## §5 Historias y criterios de aceptación

### US1 — Las secciones se proponen con lo que hay y lo que falta (Prioridad: P1; cubre AC-1 del issue)

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-1 | **Dado** una carpeta inventada con rubro confirmado, con fotos y precios y sin textos de equipo **cuando** se corre el paso 6 **entonces** lista las secciones sugeridas del rubro y para cada una qué hay (con los archivos) y qué falta | test |
| AC-2 | **Dado** el rubro "otro", o sin rubro confirmado, **cuando** se corre el paso 6 **entonces** no hay sugerencia, Harvi elige del catálogo y no hay error | test |
| AC-3 | **Dado** una sección sin material **cuando** Harvi la confirma **entonces** queda confirmada con lo que falta registrado y no se inventa contenido | test |
| AC-4 | **Dado** una sección sugerida **cuando** Harvi responde "no sé, elegí vos" **entonces** toma la sugerencia, confirmada y marcada como delegada; **y dado** secciones confirmadas **cuando** cambia el rubro **entonces** se conservan y se avisa que el rubro nuevo sugiere otras | test |

### US2 — El logo queda resuelto (Prioridad: P1; cubre AC-2 del issue)

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-5 | **Dado** un archivo de clase `logo` en el inventario **cuando** Harvi lo elige y da el texto alternativo **entonces** se copia a `src/assets/brand/` del repo del sitio y queda confirmado | test |
| AC-6 | **Dado** una carpeta sin logo **cuando** se corre el paso 7 **entonces** propone el logotipo tipográfico y "se cotiza aparte", y no avanza hasta que Harvi elija una | test |
| AC-7 | **Dado** la elección del logotipo tipográfico, y por separado la de "se cotiza aparte", **cuando** Harvi confirma **entonces** cada una queda registrada como confirmada (qué se registra, según D3) | test |
| AC-8 | **Dado** un archivo de logo de formato no aceptado, o una ruta que sale del repo, **cuando** se elige **entonces** se rechaza nombrando el campo y no cambia nada guardado | test |
| AC-9 | **Dado** el logo sin resolver **cuando** se intenta cerrar el relevamiento **entonces** el resultado es el que fije D4 | test |

### US3 — Las referencias son opcionales y se guardan con su opinión (Prioridad: P2; cubre AC-3 del issue)

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-10 | **Dado** un relevamiento sin referencias **cuando** se llega al paso 10 **entonces** se puede seguir sin error ni aviso de falta | test |
| AC-11 | **Dado** dos referencias, una que le gusta y otra que no, **cuando** se cargan **entonces** quedan guardadas con su dirección y opinión en el lugar que fije D5 | test |
| AC-12 | **Dado** referencias con esquema `javascript:`, credenciales embebidas, opinión fuera del conjunto, largo excedido o un campo de más **cuando** se cargan **entonces** cada una se rechaza nombrando el campo y no cambia nada guardado | test |
| AC-13 | **Dado** una referencia **cuando** se guarda **entonces** el módulo no abre ninguna conexión de red | arquitectura |
| AC-14 | **Dado** un `steps.logo` resuelto con archivo **cuando** se convierte a la forma del brief (`{light, dark?, alt, source, confirmedBy}`, D7-B) **entonces** con los archivos copiados pasa el `parseRelevamiento` de la plantilla (test de contrato) | test |

**Casos borde:** una carpeta sin material (todas las secciones en falta, sin error); varios archivos de clase `logo` (claro y oscuro: elige Harvi); el único logo está dentro de un manual en PDF (queda como falta: no se extrae); un archivo clasificado `logo` por el nombre pero de formato no aceptado (`.ai`, `.psd`); la misma dirección de referencia cargada dos veces (una sola, gana la última opinión de Harvi); una referencia con `user:clave@` en la dirección; cambiar el rubro después de confirmar secciones; un `relevamiento.json` sin inventario o sin `steps.profile`.

## §6 Supuestos

| Se supone | Por qué hace falta | Si es falso, se rehace |
|---|---|---|
| El catálogo de tipos de sección es el de ADR-0032 punto 4 (once tipos) | La sugerencia elige de una lista cerrada y probable | Sumar un tipo es una fila nueva en las dos tablas |
| La interacción es la conversación de la sesión de Claude Code y el CLI expone comandos para mostrar, elegir, confirmar y volver | ADR-0041: el agente conversa, el CLI guarda | Una interfaz propia, post-MVP |
| El logo en archivo usa los formatos que la plantilla ya acepta: SVG, PNG, JPEG y WebP (`templates/site/src/lib/site.ts`) | Un archivo que el build rechaza llega recién al final | Ampliar los formatos es cambio de plantilla, fuera de esta historia |
| Las secciones que dependen de datos del negocio (horarios, ubicación, contacto) se muestran como "lo trae el paso de datos" y no como falta | El paso 5 (datos) no se construyó todavía y pertenece a US-19; marcarlas como falta sería mentir | Contarlas como falta y reabrir el cálculo de "qué hay" cuando exista el paso 5 |

## §7 Riesgos y decisiones abiertas

### Decisiones abiertas

**D1 · Cómo se sugieren las secciones por rubro y qué material pide cada tipo** (FR-002, FR-003) · **Decidida: A** (developer, 2026-11-25)
- A. Dos tablas del CLI: rubro → tipos de sección, y tipo → material requerido (clases del inventario o datos del negocio). Determinista, probable y revisable a mano.
- B. El agente de la sesión propone las secciones leyendo la carpeta. Más flexible, pero cada corrida da algo distinto y no se puede probar.
- C. Tabla solo para el material por tipo; el agente elige los tipos. Mezcla: la mitad se puede probar.
- **Recomendada: A.** ADR-0041 fija "tablas antes que modelo" para lo que el rubro resuelve, la constitución XII pide que el rubro elija entre opciones genéricas, y la tabla de rubros de US-17 ya existe y se extiende con una columna.

**D2 · Qué escribe confirmar una sección (y, por extensión, el logo): el brief ahora o solo `steps`** (FR-005) · **Decidida: A** (developer, 2026-11-25)
- A. Solo `steps`: tipo, orden y lo que falta. El brief se arma en un solo paso más adelante, con todo confirmado.
- B. El brief ahora, para las secciones que ya tienen contenido del cliente. Adelanta, pero escribe contenido que todavía no existe.
- C. El brief ahora, todas las confirmadas. El esquema exige texto, fuente y confirmación por sección: una sección sin texto no lo cumple.
- **Recomendada: A.** El brief es lo publicable y zona crítica; una sección confirmada sin contenido no puede cumplir el esquema (spec 008) y la spec 011 ya guarda todo en `steps` por la misma razón. Mueve el problema a quién arma el brief (ver "Huecos" abajo). El archivo de logo sí se copia al repo en US-18 porque debe existir.

**D3 · Qué registra "se cotiza aparte" y qué es el logotipo tipográfico** (FR-009) · **Decidida: A** (developer, 2026-11-25)
- A. Ambas quedan solo en `steps.logo` (la elección, y para el tipográfico el texto, que es el nombre del negocio). Nada se dibuja ni se escribe en el brief; el diseño del logotipo ocurre cuando se decide la tipografía (ADR-0032 eje de tipografía).
- B. El CLI genera un SVG del nombre en una tipografía fija y lo guarda como logo del brief. Cumple "fije el logo" al pie de la letra, pero fija una tipografía antes del eje tipográfico y suma generación de gráficos.
- C. Como A, más un importe o una nota de cotización. Ninguna ADR define de dónde sale el importe.
- **Recomendada: A.** ADR-0031 pide "un logotipo tipográfico simple", y ADR-0032 deja la tipografía al sistema, no al relevamiento; B decide por adelantado un eje que no le toca y C inventa un dato de precio. "Se cotiza aparte" registra solo la decisión (§4).

**D4 · Si el relevamiento puede cerrarse con el logo sin resolver y si el build lo exige** (FR-010, AC-9) · **Decidida: A** (developer, 2026-11-25)
- A. No se cierra el paso 7 sin una de las tres resoluciones; el build de la plantilla sigue sin exigir logo (spec 008 FR-006).
- B. Se cierra con aviso y el logo queda pendiente. Rápido, pero contradice "obligatorio".
- C. Además, el build exige un logo en el brief. Rompe los sitios con logotipo tipográfico o "se cotiza aparte", que no tienen archivo, y cambia el contrato de una spec aprobada.
- **Recomendada: A.** "Obligatorio" se cumple como decisión confirmada, no como archivo: el issue habilita dos salidas sin archivo, y el build opcional (008 FR-006) evita tocar el esquema. Sin logo, el sitio no muestra el logo y sigue (componente `Logo.astro`).

**D5 · Dónde viven las referencias, su forma y de dónde salen los links** (FR-011, FR-012) · **Decidida: B** (developer, 2026-11-25)
- A. En `steps.references` de `relevamiento.json`, nunca publicadas; forma `{dirección, opinión, nota?}`; los links los carga Harvi en la sesión.
- B. Igual que A, y además el agente de lectura propone los links que encuentre en los textos de la carpeta, con la misma cita verificada de US-17 (FR-003 y FR-004).
- C. En el brief como clave nueva `references`. Cumple el texto literal de AC-3, pero abre la lista cerrada de claves del brief para algo que no se publica.
- **Recomendada: B.** Las referencias son insumo de diseño, no dato del negocio: publicar la dirección de un tercero sería contenido sin fuente (XI), y ADR-0031 punto 6 pone todo en `relevamiento.json`, así que "en el brief" de AC-3 se lee como el archivo del relevamiento (ver tabla de tensiones). El inventario no detecta links (clasifica por nombre y extensión), pero ADR-0031 paso 10 pide "links en la carpeta": el agente de US-17 ya lee los textos, por eso B sin tocar el inventario. Sumar un revisor `security`: texto del cliente leído por un modelo.

**D6 · Si rubro, acción y tono pasan al brief en US-18 o en US-19** (FR-014) · **Decidida: B** (developer, 2026-11-25). Pendiente: el ticket de US-19 (#71) debe depender también de US-18 y decir que arma el brief desde `steps`.
- A. En US-18: se aprovecha que ya se leen. Pero hay que decidir el destino de cada uno (tipo de schema.org, botón principal) sin el paso 5.
- B. En US-19, donde se confirman los datos y se arma el brief.
- C. En ninguna: se quedan en `steps` y los consume la generación.
- **Recomendada: B.** US-19 es la confirmación humana que habilita las opciones (ADR-0032 punto 1) y es el único punto donde el brief se arma con todo confirmado; US-18 no necesita el brief para sugerir secciones (lee `steps.profile`). Cierra la deuda que dejó 011 §4.

**D7 · Procedencia del logo: fuente y quién lo confirmó** (FR-008) · **Decidida: B** (developer, 2026-11-25). Nota (2026-11-26): el esquema ya la tenía (`parseLogo`, #66); el costo de zona crítica no aplica.
- A. Solo en `steps.logo` (archivo del inventario y confirmación); `brief.logo` no cambia (`{light, dark?, alt}`).
- B. `brief.logo` suma `source` y `confirmedBy`, como todo dato publicable, obligatorios cuando hay logo.
- C. Sin procedencia: el logo es un archivo del cliente y basta que esté.
- **Recomendada: B.** La constitución XI nombra al logo entre lo que "no se inventa" y exige fuente y confirmación para todo dato que llega al sitio; hoy es la excepción dentro del brief. Costo: cambia el esquema (zona crítica: test por campo y 100 % de ramas, AC-14) y obliga a actualizar los briefs de ejemplo. Si el developer prefiere no tocar el esquema en esta historia, A deja la procedencia en `steps` y se difiere B.

### Tensiones entre la historia y lo vigente

| Tensión | La historia dice | Lo vigente dice | Propuesta | Por qué |
|---|---|---|---|---|
| Dónde quedan las referencias | AC-3: "quedan en el brief" | Constitución XI y esquema del brief: el brief es lo publicable, con lista cerrada de claves (`site.ts`); ADR-0031 punto 6: todo en `relevamiento.json` | `steps.references`, no publicadas (D5) | Una dirección de terceros sin fuente publicada violaría XI; "brief" como el archivo se lee sin contradecir a ADR-0031 |
| Logo obligatorio | AC-2: "El logo es obligatorio" | Spec 008 FR-006: el logo es opcional en el brief | Obligatorio como decisión confirmada, opcional como archivo (D4) | Evita romper el esquema y los sitios sin archivo |
| Alcance de "brief" en el ticket | Ruta SDD por AC-2 y AC-3 sobre el esquema del brief | Con D4-A y D5-B ninguno toca el esquema; D7-B ya estaba en el esquema (#66) | Resuelto (2026-11-26): ninguna decisión toca el esquema; la ruta sigue SDD porque la spec ya está aprobada | La premisa "el logo no tiene procedencia" era falsa (`site.ts:376-384`) |

No hay contradicción directa con una ADR; las tensiones son con la constitución y con spec 008, y se resuelven en el gate.

### Huecos y riesgos

- **Quién arma el brief desde `steps`:** US-17 y US-18 guardan todo en `steps` y ninguna historia asume armar el brief con rubro, secciones y logo confirmados. US-19 (AC-1: "sin confirmación no se avanza a las opciones") es el candidato natural, pero su ticket depende de US-14 y US-17, no de US-18. Decidir dónde vive ese mecanismo es del `architect` o del lead; esta spec no lo cierra.
- **Paso 5 sin construir:** el orden de ADR-0031 pone los datos del negocio antes de las secciones, pero se construyen en US-19; el supuesto 4 de §6 lo cubre con un valor provisional.
- **Dos tablas nuevas que mantener** (secciones por rubro y material por tipo): como la de datos obligatorios por rubro (ADR-0031, consecuencias), hay que armarlas y revisarlas a mano.
- **Inyección de instrucciones:** con D5-B, el agente lee texto del cliente para encontrar links. Valen las barreras de ADR-0041 (solo lectura, campos cerrados, validación y cita verificada) y la revisión `security` de US-17.
- **Numeración:** esta spec vive en `specs/012-...` y la rama activa es `070-secciones-logo-referencias`. Lo último sigue la convención de `###-slug` del número de issue; confirmar cuál manda antes del PR.
