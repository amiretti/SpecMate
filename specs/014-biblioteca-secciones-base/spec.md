---
id: US-20 (#100)
titulo: Sumar, combinar y verificar cada variante de sección sola, sobre un contrato de tokens común
estado: hecha             # borrador | aprobada | en curso | hecha | bloqueada | descartada
origen: https://github.com/amiretti/SpecMate/issues/100
analisis: no existe analysis.md; la spec parte del issue, ADR-0040 punto 3 y 4, ADR-0032 punto 4 y las specs 008 y 010
depende_de: []
revisa: developer (gate de spec, aprobada el 2026-12-01: "sí, aprobada", D1 = solo variantes de prueba); revisor `security` antes del merge (plantilla del sitio, zona crítica)
zona_critica: sí, plantilla del sitio y contrato de tokens que lee el CLI (project-guard §5)
estimacion: M · ~300k tok · ~10 h (actualizada en el plan) (frontend `estándar`; security `máximo` al final)
---

# Base de la biblioteca de secciones

## §1 Fuentes

| Fuente | Qué impone |
|---|---|
| Issue #100 (épica E4, #22) | "Como dueño de Harvi, quiero una base común para las variantes de sección, para que cada una se pueda sumar, combinar y verificar sola sin tocar las demás." AC-1 a AC-4 del ticket: descubrimiento por ruta, contrato de tokens ampliado, nada suelto, verificación aislada |
| ADR-0040 punto 3 | "Una variante de sección es un componente `src/sections/<tipo>/<Variante>.astro` que se descubre por su ruta: sumar una variante no toca un registro. Una opción que nombra una variante inexistente rompe el build." · "Una variante se estiliza solo con tokens (`--color-*`, `--font-*`, `--space-*`, `--radius`) y con estilos acotados a ella." · el contrato suma "el color de marca secundario y su texto encima, un tinte suave, un fondo oscuro fijo y su texto encima, una segunda familia (títulos) y un tamaño de portada. Los colores se usan siempre en pareja (fondo y texto encima)." |
| ADR-0040 punto 4 | "El brief admite secciones de contenido libre (título y texto, o lista), con fuente y confirmación, para lo que no es un tipo conocido ("cómo funciona", "qué incluye")." |
| ADR-0032 punto 4 | Tipos: portada, servicios, sobre nosotros, equipo, galería, precios, horarios, ubicación, testimonios, preguntas frecuentes y contacto · "Cada variante se verifica una vez en la biblioteca (accesibilidad, CSP, responsive, peso) y otra vez en cada sitio." |
| Spec 010 y `packages/cli` (`node-site-tokens.ts`) | El CLI lee la lista de tokens obligatorios de la plantilla (`TOKEN_PATHS`): sumar tokens cambia lo que el CLI exige |
| Constitución XII · `templates/site/AGENTS.md` | Tests con datos inventados · CSS sin nada inline ni literales (detector `css-literals` ya existente) |

## §2 Valor y criterios de éxito

**Para** el dueño de Harvi **que** va a armar tres opciones por cliente combinando secciones, **esto cambia** que una
variante nueva se suma dejando un archivo en su carpeta, se verifica sola antes de usarla en un sitio y hereda los colores
y las tipografías de cualquier opción sin tocar su código.

- **SC-001**: sumar una variante toca 1 archivo (el de la variante) y 0 registros o listas.
- **SC-002**: el 100 % de las variantes de la biblioteca pasa el control de literales y la verificación aislada; una
  variante que falla la nombra en el mensaje.
- **SC-003**: una variante se verifica sola sin construir un sitio completo de cliente.

## §3 Requisitos funcionales

- **FR-001**: Una variante DEBE vivir en `src/sections/<tipo>/<Variante>.astro`, con `<tipo>` igual a un id de tipo del
  CLI (`hero`, `services`, `about`, `team`, `gallery`, `prices`, `hours`, `location`, `testimonials`, `faq`, `contact`).
- **FR-002**: La biblioteca DEBE descubrir las variantes por su ruta: agregar o quitar un archivo cambia lo disponible sin
  editar ningún otro archivo.
- **FR-003**: Una composición (lista ordenada de `<tipo>/<Variante>`) que nombra una variante o un tipo inexistente DEBE
  hacer fallar el build con un mensaje que nombra lo que falta.
- **FR-004**: Una carpeta de tipo que no es un id conocido DEBE hacer fallar el control de la biblioteca nombrándola.
- **FR-005**: El contrato de tokens DEBE sumar, en claro y en oscuro: secundario y su texto encima, tinte suave y su texto
  encima, fondo oscuro fijo y su texto encima; y además una segunda familia (títulos) y un tamaño de portada.
- **FR-006**: Cada color de fondo del contrato DEBE tener su color de texto en pareja; un contrato con un fondo sin su
  pareja DEBE rechazarse nombrando el token que falta.
- **FR-007**: Una variante que usa un color, una familia, un tamaño de letra, un espaciado o un radio suelto en vez de un
  token DEBE hacer fallar el control nombrando el archivo y la línea.
- **FR-008**: Los estilos de una variante DEBEN quedar acotados a ella: no cambian el aspecto de otra sección ni del resto
  de la página.
- **FR-009**: Una variante DEBE poder verificarse sola sobre un brief inventado, con los controles de accesibilidad
  (incluido contraste de cada pareja de colores), CSP, responsive y peso.
- **FR-010**: El CLI DEBE seguir leyendo la lista de tokens obligatorios de la plantilla; los tokens nuevos aparecen en lo
  que exige sin cambiar su código.

**Entidades clave:** *Variante*: tipo, nombre, archivo. *Composición*: lista ordenada de variantes que pinta una página.
*Contrato de tokens*: los tokens obligatorios, con las parejas fondo/texto.

## §4 Fuera de alcance

- Variantes reales de cada tipo (US-23 y US-24) y la migración de las secciones actuales de `index.astro` a variantes
  (ver D1).
- Estilo base vendible, header y footer (US-21).
- Campos nuevos del brief para equipo, galería, precios y testimonios (US-22).
- El archivo de opción con paleta, tipografía, header y footer (E3); acá la composición es solo la lista de secciones.
- Traducir el archivo de tokens de diseño del cliente (W3C DTCG) al contrato (ADR-0040 punto 4): otra historia.
- "Cómo funciona" y "qué incluye" como tipos: ADR-0040 punto 4 ya los fija como secciones de contenido libre del brief.

## §5 Historias y criterios de aceptación

### US1 — Sumar y combinar variantes por ruta (Prioridad: P1)

Harvi deja un archivo de variante en su carpeta y una composición la usa. **Prueba independiente:** un build con una
composición de variantes de prueba.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-1 | **Dado** una variante nueva en `src/sections/<tipo>/<Variante>.astro` **cuando** una composición la nombra **entonces** el build la pinta, sin editar otro archivo | integración (build) |
| AC-2 | **Dado** una composición que nombra `services/NoExiste` **cuando** se construye **entonces** el build falla y el mensaje dice `services/NoExiste` | integración (build) |
| AC-3 | **Dado** una carpeta `src/sections/servicios/` **cuando** corre el control de la biblioteca **entonces** falla nombrando `servicios` | unit |
| AC-4 | **Dado** dos variantes en la misma página **cuando** una define un estilo para un elemento **entonces** el mismo elemento de la otra no cambia | e2e (navegador) |

### US2 — Contrato de tokens común (Prioridad: P1)

Toda variante usa el mismo contrato, así cualquier opción la pinta con su paleta. **Prueba independiente:** los tests del
contrato y del CLI.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-5 | **Dado** el `tokens.json` de ejemplo **cuando** se genera el CSS de tokens **entonces** incluye secundario, tinte y fondo oscuro fijo con su texto, en claro y en oscuro, la segunda familia y el tamaño de portada | unit |
| AC-6 | **Dado** un contrato al que le falta el texto de un fondo (p. ej. el del tinte) **cuando** se valida **entonces** se rechaza nombrando ese token | unit |
| AC-7 | **Dado** un sitio cuyo `tokens.json` no tiene los tokens nuevos **cuando** el CLI lo lee **entonces** los reporta como faltantes por nombre | integración (CLI) |
| AC-8 | **Dado** una variante con `color: #333`, `font-size: 18px` o `padding: 12px` **cuando** corre el control **entonces** falla con archivo, línea y tipo de literal | unit |

### US3 — Verificar una variante sola (Prioridad: P1)

Antes de entrar a un sitio, cada variante pasa los controles sola. **Prueba independiente:** correr la verificación de una
variante de prueba sana y de una rota.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-9 | **Dado** una variante sana y un brief inventado **cuando** se verifica sola **entonces** pasa accesibilidad, CSP, responsive y peso | e2e (build + navegador) |
| AC-10 | **Dado** una variante con una pareja de colores sin contraste suficiente, o con un script inline **cuando** se verifica sola **entonces** falla el control que corresponde nombrando la variante | e2e (build + navegador) |

**Casos borde:** variante con el mismo nombre en dos tipos (válido: la ruta las distingue, AC-1) · composición vacía
(build válido sin secciones de biblioteca) · nombre de variante con espacios o minúscula inicial (rechazado por el control
de la biblioteca, AC-3).

## §6 Supuestos

| Se supone | Por qué hace falta | Si es falso, se rehace |
|---|---|---|
| Ningún sitio de cliente real tiene todavía un `tokens.json` (E2 no corrió con un cliente real) | Sumar tokens obligatorios rompe un `tokens.json` existente | AC-7 pasa a migración o a tokens opcionales con derivación |
| Los nombres de carpeta son los ids del CLI en inglés | Un solo vocabulario entre el relevamiento y la biblioteca | Renombrar carpetas y el control de AC-3 |
| La composición de esta historia es una lista provisoria en la plantilla; E3 la mueve al archivo de opción | E3 todavía no existe y AC-1/AC-2 necesitan una composición | E3 cambia dónde vive la lista, no el mecanismo |
| Los controles de accesibilidad, CSP, responsive y peso que ya corren sobre `dist/` sirven para una página de una variante | Reusar en vez de duplicar controles | La verificación aislada necesita sus propios controles |

## §7 Riesgos y decisiones abiertas

- **D1 · Variantes reales en esta historia.** Cerrada 2026-12-01 en el gate: **ninguna**; US-20 se prueba con variantes de prueba y deja
  `index.astro` como está; US-23 migra las secciones actuales. Alternativa: migrar ya una sección (p. ej. contacto) para
  probar la base con algo real, a costo de pisar el alcance de US-23. Decide el developer en el gate.
- **Contrato que consume el CLI** (FR-010, AC-7): sumar tokens obligatorios cambia lo que `specmate` exige a cada sitio;
  es un contrato consumido (riesgo alto, ítem 3). Mitigado por el supuesto 1.
- **Zona crítica:** la verificación aislada genera páginas con CSP; revisión `security` antes del merge.
- Sin contradicciones entre fuentes.
