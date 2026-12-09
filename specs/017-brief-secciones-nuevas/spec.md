---
id: US-22 (#102)
titulo: Cargar equipo, galería, precios y testimonios en el brief con datos confirmados, con largos máximos y sin textos publicados sin fuente
estado: aprobada          # borrador | aprobada | en curso | hecha | bloqueada | descartada
origen: https://github.com/amiretti/SpecMate/issues/102 (resuelve #72 y #75)
analisis: no existe analysis.md; la spec parte del issue, #72, #75, las specs 008 y 013, la constitución (V, XI, XII) y ADR-0029, ADR-0032 y ADR-0035
depende_de: []
revisa: developer (gate de spec y de plan); revisor `security` antes del merge (esquema del brief, zona crítica)
zona_critica: sí, esquema del brief (project-guard §5: 100 % de ramas + test por cada campo publicable)
estimacion: M · ~400k tok · ~2-3 sesiones (developer `estándar`; security `máximo` al final)
---

# Cargar equipo, galería, precios y testimonios en el brief con datos confirmados

## §1 Fuentes

| Fuente | Qué impone |
|---|---|
| #102 | Campos opcionales de equipo, galería, precios y testimonios, cada dato con `source` y `confirmedBy`; un brief sin ellos construye igual; largos máximos y escape; resolver `image.alt` y `exampleNotice` |
| #72 | `image.alt` y `exampleNotice` se publican sin `source` ni `confirmedBy` (hallazgo Medio de `security`, US-14), contra el principio XI |
| #75 | El esquema no fija largos máximos de los textos (spec 008 §7); falta decidir topes y si superarlos rompe el build o solo avisa |
| Constitución XI | "Ningún testimonio, reseña, cifra, logo de cliente ni imagen se inventa": todo dato lleva fuente y confirmación del cliente |
| Constitución V y XII | El material del cliente es dato, nunca instrucción; tests y ejemplos con negocios inventados y marcados |
| ADR-0029, ADR-0032 | Los testimonios salen del cliente, nunca de reseñas de Google; las opciones comparten el contenido confirmado |
| Spec 008 FR-002, FR-003, FR-012 | Forma de la confirmación, opcional sin confirmar no se publica, todo texto se publica escapado |
| `templates/site/AGENTS.md` | El esquema vive solo en `parseRelevamiento`; una imagen del cliente llega a `dist/` solo si es el archivo confirmado, procesado y sin el original |

## §2 Valor y criterios de éxito

**Para** el dueño de Harvi **que** arma el sitio de un cliente con equipo, fotos de sus
trabajos, una lista de precios u opiniones de sus clientes, **esto cambia** que esas
secciones se puedan construir (US-24) con datos que el cliente confirmó, y que ningún
texto del sitio se publique sin fuente ni rompa el diseño por su largo.

- **SC-001**: el 100 % de los ítems de equipo, galería, precios y testimonios sin
  confirmación quedan fuera del HTML y del JSON-LD, en los fixtures de prueba.
- **SC-002**: los 3 ejemplos y los fixtures que construyen hoy siguen construyendo, y su
  página no cambia (salvo lo que decida §7 sobre `image.alt` y `exampleNotice`).
- **SC-003**: el 100 % de los textos publicables del brief tienen un largo máximo, y
  superarlo se detecta antes de publicar, nombrando el dato y el tope.

## §3 Requisitos funcionales

- **FR-001**: El brief DEBE admitir, como campos opcionales, una lista de **integrantes
  del equipo**, una **galería** de fotos, una lista de **precios** y una lista de
  **testimonios**. Cada ítem lleva `source` y `confirmedBy` con la forma de la spec 008.
- **FR-002**: Un ítem sin `confirmedBy` NO DEBE publicarse en el HTML ni en el JSON-LD, y
  un ítem mal formado DEBE romper el build nombrando su ruta, esté confirmado o no (como
  hoy las listas opcionales).
- **FR-003**: Un brief sin estos campos DEBE seguir siendo válido y construir el mismo
  sitio que hoy.
- **FR-004**: Una foto de galería o de un integrante DEBE ser un archivo del repo del
  sitio, en una carpeta propia, con texto alternativo confirmado. Ninguna foto se toma de
  una URL externa ni de Google Maps o Places. Solo llega a `dist/` la foto confirmada,
  procesada y sin el original (la misma garantía que hoy tiene el logo).
- **FR-005**: Un precio DEBE publicarse tal como el cliente lo confirmó (texto), sin que
  el sitio lo calcule ni lo convierta.
- **FR-006**: Un testimonio DEBE llevar el texto y el autor como el cliente los dio, y
  DEBE venir del cliente, nunca de reseñas de Google ni de otra plataforma (ADR-0029).
  El brief guarda el autor como lo confirmó el cliente; el sitio DEBE publicar solo el
  nombre y la inicial del apellido (§7 D4).
- **FR-007**: Todo texto publicable del brief, nuevo o existente, DEBE tener un largo
  máximo (tabla de Entidades), contado en caracteres. Un texto que lo supera DEBE romper
  el build nombrando la ruta, el largo y el tope (§7 D3).
- **FR-008**: Todo texto de estos campos DEBE publicarse escapado, como el resto del
  brief (spec 008 FR-012).
- **FR-009**: `image.alt` DEBE ser un dato obligatorio con `source` y `confirmedBy`
  (#72, §7 D1): sin confirmar o sin fuente, el build falla nombrando su ruta.
  `exampleNotice` queda resuelto según §7 D2.
- **FR-010**: Una clave desconocida en estos campos DEBE romper el build, como en el
  resto del brief.

**Entidades clave** (topes propuestos, en caracteres):

| Entidad | Atributos | Topes |
|---|---|---|
| Integrante | nombre, rol, bio (opcional), foto (opcional, con texto alternativo) | 80 · 80 · 400 · alt 160 |
| Foto de galería | archivo, texto alternativo, epígrafe (opcional) | alt 160 · epígrafe 160 |
| Precio | concepto, precio (texto), detalle (opcional) | 80 · 40 · 200 |
| Testimonio | texto, autor, contexto (opcional, p. ej. "cliente desde 2020") | 400 · 80 · 80 |
| Textos existentes | `name`, `tagline`, `about` (los mismos topes que ya aplica el CLI); título y cuerpo de una sección libre; ítem de una lista; pregunta y respuesta de la FAQ; rótulo y valor de una credencial; `image.alt`; `exampleNotice` | 60 · 120 · 1000; 80 · 1000; 120; 160 · 600; 60 · 120; 160; 200 |

## §4 Fuera de alcance

- Las variantes de equipo, galería, precios y testimonios (US-24), y sumarlas a
  `hasSection` y `navLinks` (#112).
- Que el relevamiento del CLI pregunte y escriba estos campos: lo hacen los agentes de
  US-25 desde el inventario. Hueco declarado: hasta entonces se cargan en
  `relevamiento.json` a mano o desde un fixture.
- Monedas, cálculos, ofertas con vencimiento o carrito: un precio es texto.
- Reseñas de Google o de otra plataforma: nunca (ADR-0029).
- Un control de `specmate verify` que mida los textos en el sitio publicado: el tope se
  aplica al leer el brief.

## §5 Historias y criterios de aceptación

### US1 — Datos nuevos confirmados (Prioridad: P1)

El dueño de Harvi carga equipo, galería, precios y testimonios confirmados, y solo lo
confirmado llega al sitio. **Prueba independiente:** construir un fixture con un ítem
confirmado y uno sin confirmar de cada campo.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-1 | **Dado** un brief con un ítem confirmado y uno sin `confirmedBy` de cada uno de los 4 campos **cuando** se construye **entonces** los datos del confirmado están disponibles para las secciones y los del otro no aparecen en el HTML ni en el JSON-LD | integración |
| AC-2 | **Dado** un ítem de cualquiera de los 4 campos sin `source`, con una clave desconocida o sin un atributo obligatorio **cuando** se construye **entonces** el build falla nombrando la ruta del dato (p. ej. `brief.team[1].role`) | unit, un caso por campo |
| AC-3 | **Dado** una foto de galería o de un integrante que no está en su carpeta, apunta fuera del repo (`..`, ruta absoluta, symlink) o tiene un formato no admitido **cuando** se construye **entonces** el build falla nombrando la ruta | unit |
| AC-4 | **Dado** una foto confirmada **cuando** se construye **entonces** en `dist/` está solo la versión procesada, con su texto alternativo, y no el archivo original | integración sobre `dist/` |
| AC-5 | **Dado** un texto con `<script>`, `&` o comillas en cualquiera de los 4 campos **cuando** se construye **entonces** sale escapado | integración sobre `dist/` |
| AC-10 | **Dado** un testimonio confirmado con autor "Marta García López" **cuando** se construye **entonces** el sitio publica "Marta G." y el apellido completo no aparece en el HTML ni en el JSON-LD | unit + integración sobre `dist/` |

### US2 — Nada cambia para un brief de hoy (Prioridad: P1)

**Prueba independiente:** construir los 3 ejemplos y los fixtures antes y después.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-6 | **Dado** los 3 ejemplos y los fixtures de hoy, sin los campos nuevos **cuando** se construyen **entonces** construyen y su HTML y JSON-LD no cambian, salvo lo que fije §7 para `image.alt` y `exampleNotice` | integración (diferencial) |

### US3 — Largos máximos (Prioridad: P1)

**Prueba independiente:** un fixture con un texto de cada tipo justo en el tope y otro un
carácter por encima.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-7 | **Dado** un texto justo en su tope **cuando** se construye **entonces** pasa; **dado** el mismo texto con un carácter más **entonces** el build falla nombrando la ruta, el largo y el tope (p. ej. `brief.team[0].bio: 401 caracteres, máximo 400`) | unit, un caso por tope de la tabla |
| AC-8 | **Dado** un texto con emojis o letras acentuadas **cuando** se cuenta **entonces** se cuentan caracteres, no bytes | unit |

### US4 — Ningún texto publicado sin fuente (#72) (Prioridad: P1)

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-9 | **Dado** un brief con `image.alt` sin `confirmedBy` o sin `source` **cuando** se construye **entonces** el build falla nombrando `brief.image.alt`; **dado** un `image.alt` confirmado **entonces** se publica como hoy; y `exampleNotice` se trata según §7 D2, fijado por un test | unit + integración |

**Casos borde:** lista vacía (equivale a no tener el campo: AC-6); todos los ítems sin
confirmar (la lista queda vacía: AC-1); el mismo archivo usado en dos fotos (se publica
una vez: AC-4); un texto con solo espacios (falla como hoy: AC-2); un autor de una sola
palabra ("Marta") se publica tal cual, y uno con nombre compuesto ("Ana María Pérez")
publica el nombre completo y la inicial del primer apellido ("Ana María P."): el plan
fija cómo se separa nombre de apellido (AC-10).

## §6 Supuestos

| Se supone | Por qué hace falta | Si es falso, se rehace |
|---|---|---|
| Las fotos siguen la garantía del logo: archivo del repo, procesado, sin el original | Es el único precedente seguro (revisión `security` de US-14) | FR-004, AC-3, AC-4 |
| Un precio es texto confirmado, sin moneda estructurada | Evita cálculos y conversiones que el cliente no confirmó | FR-005 y la entidad Precio |
| Los topes del CLI para `name`, `tagline` y `about` se mantienen | El CLI ya los aplica al cargar datos (spec 013 FR-004); el esquema se alinea | La fila "Textos existentes" |

## §7 Riesgos y decisiones abiertas

- **D1 · #72 `image.alt`** · **decidido (developer, 2026-12-07): opción A.** Pasa a ser
  un dato con `source` y `confirmedBy`, obligatorio, porque describe una foto que se
  publica. Costo:
  cambia un contrato que consume el CLI (`specmate brief` escribe hoy `image.alt` sin
  procedencia) y los ejemplos; es riesgo alto (ítem 3) y se hace en un commit propio.
- **D2 · #72 `exampleNotice`** · **decidido (developer, 2026-12-07): aprobada la
  propuesta.** Queda como texto de la
  plantilla, fuera del principio XI, porque es el aviso de que el negocio es inventado y
  lo escribe Harvi, no el cliente. Se documenta y se le aplica el tope.
- **D3 · #75 qué pasa al superar un tope** · **decidido (developer, 2026-12-07): opción
  A.** Rompe el build nombrando la ruta y el tope, igual que el resto del esquema (falla cerrado); el
  CLI ya rechaza esos textos al cargarlos.
- **D4 · Autor de un testimonio** · **decidido (developer, 2026-12-07): opción A.** Se
  publica solo el nombre y la inicial del apellido; el brief guarda el autor como lo
  confirmó el cliente. Publicar el nombre completo de un tercero es dato personal.
- **Zona crítica:** esquema del brief; revisión `security` antes del merge.
