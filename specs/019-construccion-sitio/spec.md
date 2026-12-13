---
id: US-25
titulo: Construir el sitio de un cliente desde su relevamiento y una composición
estado: borrador
origen: https://github.com/amiretti/SpecMate/issues/105
analisis: no requerido (mapa del estado actual en el Registro de la sesión; las reglas salen de ADR-0032, ADR-0040 y ADR-0041)
depende_de: [US-23, US-24]
revisa: developer (Harvi)
zona_critica: sí — el esquema del brief y los controles de verify (project-guard §5), y archivos del cliente que entran al repo del sitio
estimacion: ~1.2M tok · ~5 sesiones · ~2.500 líneas (código + tests + docs)
---

# US-25 · Construcción del sitio desde el relevamiento

## §1 Fuentes

| Fuente | Qué impone |
|---|---|
| `#105` | "Como dueño de Harvi, quiero construir el sitio de un cliente desde su relevamiento y una composición, para no escribir HTML a mano." AC-1 a AC-4 del ticket |
| `ADR-0032 §1, §3, §5` | La composición es "la secuencia de secciones y la **variante** de cada una", sale de "rubro, objetivo y material disponible" y la decide el sistema "con motivo escrito"; un ajuste "se edita la composición o el contenido en `relevamiento.json`, nunca el HTML a mano"; lo que la biblioteca no tiene es "una sección a medida, marcada como tal, con los mismos controles", y se cotiza |
| `ADR-0040 §2, §3` | Topes de 450k tokens por sitio y 60k por ajuste; una variante se encuentra por su ruta y una variante nombrada sin archivo rompe el build |
| `ADR-0041` | Los agentes de la sesión proponen y el CLI es la puerta: el CLI nunca llama a un modelo, valida la propuesta entera y nada inferido queda confirmado sin una acción de Harvi |
| `#113`, `#114` | Los agentes de US-25 garantizan que un testimonio salga del material del cliente y separan nombre y apellido del autor |
| `templates/site/AGENTS.md`, `packages/cli/AGENTS.md` | Todo dato publicable lleva `source` y `confirmedBy`; un archivo del cliente entra al sitio con un nombre propio, nunca el suyo; nada derivado del cliente se vuelve a tipear en un comando |

## §2 Valor y criterios de éxito

**Para** Harvi, **que** hoy termina el relevamiento de un cliente y no tiene cómo pasar
de ahí a un sitio armado sin cargar textos, fotos y secciones a mano, **esto cambia**
que el sitio sale del relevamiento: los agentes proponen la composición, los textos y
las fotos con su fuente, Harvi confirma, y un ajuste es una edición de datos, no de HTML.

- **SC-001**: Los sitios de 3 rubros inventados distintos se construyen y pasan el 100 %
  de los controles de ADR-0030, sin que nadie edite un archivo de página ni de sección.
- **SC-002**: El 100 % de los textos y fotos publicados en esos 3 sitios tiene fuente
  (un archivo del material del cliente) y confirmación de Harvi.
- **SC-003**: Construir cada uno de esos sitios consume como mucho 450k tokens, y un
  ajuste de composición como mucho 60k (ADR-0040).
- **SC-004**: Un ajuste de composición (otra variante, otro orden, sacar una sección)
  se aplica sin tocar más archivos que la composición del sitio.

## §3 Requisitos funcionales

- **FR-001**: El sistema DEBE armar la composición de un sitio (la lista ordenada de
  secciones y la variante de cada una) desde el rubro, el objetivo y el material
  confirmados en el relevamiento, con un motivo escrito por cada variante elegida. Una
  tabla por rubro y objetivo da la composición de partida, sin modelo; un agente solo
  cambia variantes según el material disponible (por ejemplo, una galería en tira si hay
  varias fotos), con motivo, y el CLI valida el cambio (decisión del developer, opción C).
- **FR-002**: La composición DEBE vivir en un archivo versionado del repo del sitio, y el
  build DEBE leerla de ahí; sin ese archivo, el sitio usa la composición por defecto.
- **FR-003**: Una composición con un tipo o una variante que no existen, un tipo
  repetido o una sección sin datos confirmados DEBE rechazarse nombrando el elemento, sin
  escribir nada.
- **FR-004**: Los agentes DEBEN proponer los textos publicables de las secciones
  (sobre el negocio, servicios, equipo, precios y testimonios) solo desde el material del
  cliente, cada uno con su archivo de origen y la cita que lo respalda; el CLI DEBE
  rechazar un texto sin fuente o cuya cita no esté en el archivo, y ninguno se publica
  hasta que Harvi lo confirma.
- **FR-005**: Un testimonio propuesto DEBE salir del material del cliente (nunca de una
  plataforma de reseñas) y separar el nombre y el apellido del autor (#113, #114).
- **FR-006**: Los agentes DEBEN elegir las fotos de equipo y galería entre las fotos del
  inventario, por el número que muestra el comando (nunca por ruta), con su texto
  alternativo; el CLI DEBE copiarlas al sitio con un nombre propio, nunca el del cliente,
  y avisar si una foto tiene baja resolución.
- **FR-007**: El brief DEBE incluir el equipo, la galería, los precios, los testimonios y
  las secciones libres confirmados, con su `source` y su `confirmedBy`.
- **FR-008**: La composición DEBE admitir una sección a medida: vive en el repo del
  cliente y no en la biblioteca, queda marcada como a medida en la composición y en el
  informe del sitio, y se cotiza aparte.
- **FR-009**: Una sección a medida DEBE pasar los mismos controles que una variante de la
  biblioteca (reglas de estilo, accesibilidad, comportamiento, HTML y peso); si falla uno,
  o si no está marcada como a medida, el build falla nombrándola.
- **FR-010**: El CLI NO DEBE llamar a ningún modelo: los agentes de la sesión proponen
  por la entrada del comando y el CLI valida (ADR-0041).
- **FR-011**: El sistema DEBE construir y verificar los sitios de tres rubros inventados
  distintos con la biblioteca, sin datos de clientes reales.

**Entidades clave:**
- **Composición**: la lista ordenada de secciones de un sitio, cada una con su variante,
  su motivo y la marca de "a medida" cuando corresponde.
- **Propuesta de contenido**: un texto o una foto propuestos por un agente, con su
  archivo de origen, su cita y su estado (propuesto o confirmado por Harvi).
- **Sección a medida**: una sección que la biblioteca no tiene, propia de un cliente, con
  los mismos controles y cotizada aparte.

## §4 Fuera de alcance

- Las tres opciones con paleta, tipografía, header y footer, y la elección del cliente:
  son E3 (ADR-0040 §3). Acá la composición es solo la lista de secciones.
- El mix y la opción nueva de ADR-0032 §5; acá solo se pide que un ajuste de composición
  no toque HTML.
- Publicar el sitio y el informe de `specmate verify`: son E5.
- Sumar la sección a medida a la biblioteca: si se repite en varios clientes, es una
  variante nueva en otra historia.
- Generar fotos o textos que el cliente no dio: lo que falta queda como faltante.

## §5 Historias y criterios de aceptación

### US1 — Componer el sitio desde el relevamiento (Prioridad: P1)

Harvi obtiene la composición del sitio desde el relevamiento confirmado, con un motivo
por variante, guardada en el repo del sitio. **Prueba independiente:** un relevamiento
inventado confirmado produce un archivo de composición que el build usa.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-1 | **Dado** un relevamiento con rubro, objetivo y material confirmados **cuando** se arma la composición **entonces** el repo del sitio tiene su archivo, con una variante y un motivo por sección, y el sitio construido muestra esas secciones en ese orden | integración |
| AC-2 | **Dado** una composición con una variante inexistente, un tipo repetido o una sección sin datos confirmados **cuando** se valida **entonces** se rechaza nombrando el elemento y no se escribe nada | unit |
| AC-3 | **Dado** un sitio construido **cuando** se cambia una variante, el orden o se saca una sección en la composición **entonces** el sitio nuevo lo refleja y ningún otro archivo cambió | integración |

### US2 — Contenido propuesto por los agentes, con fuente (Prioridad: P1)

Los agentes proponen textos y fotos desde el material del cliente; el CLI los valida y
Harvi los confirma antes de publicarlos. **Prueba independiente:** una propuesta con
citas reales y una inventada; solo la primera se puede confirmar y publicar.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-4 | **Dado** una propuesta de textos de secciones **cuando** un texto no tiene archivo de origen o su cita no está en el archivo **entonces** el CLI lo rechaza nombrando el campo y el resto no queda confirmado | integración |
| AC-5 | **Dado** un testimonio propuesto **cuando** su fuente nombra una plataforma de reseñas o el autor no separa nombre y apellido **entonces** se rechaza nombrando el campo | unit |
| AC-6 | **Dado** una foto elegida por número del inventario **cuando** se confirma **entonces** queda en el sitio con un nombre que no es el del cliente, con su `alt`, `source` y `confirmedBy`, y el sitio la publica | integración |
| AC-7 | **Dado** textos y fotos confirmados **cuando** se arma el brief **entonces** incluye equipo, galería, precios, testimonios y secciones libres con su procedencia; lo no confirmado no aparece | integración |

### US3 — Sección a medida (Prioridad: P2)

Harvi agrega a un sitio una sección que la biblioteca no tiene, marcada y con los
mismos controles. **Prueba independiente:** una sección a medida que pasa los controles
y otra que usa un color suelto.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-8 | **Dado** una sección a medida en el repo del cliente, marcada en la composición **cuando** se construye y se verifica **entonces** pasa las reglas, `a11y`, `behavior`, `html` y peso, y figura como a medida | integración |
| AC-9 | **Dado** una sección a medida que rompe una regla de estilo, o que no está marcada **cuando** se construye **entonces** el build falla nombrándola | integración |

### US4 — Tres rubros construidos con la biblioteca (Prioridad: P2)

**Prueba independiente:** los tres sitios inventados, construidos de punta a punta.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-10 | **Dado** los relevamientos inventados de tres rubros distintos **cuando** se construyen sus sitios **entonces** los tres pasan todos los controles de ADR-0030 y cada texto y foto publicados tiene fuente | integración |
| AC-11 | **Dado** esos tres sitios **cuando** Harvi los recorre **entonces** se ven distintos entre sí (composición y variantes) y el consumo de cada uno quedó bajo 450k tokens | manual — ver los tres en el navegador y el conteo de tokens de la sesión |

**Casos borde:** un rubro cuyo material no alcanza para una sección sugerida (la
sección no entra y queda como faltante, AC-2) · una foto que pesa demasiado aun
recomprimida (falla nombrando el archivo, ya cubierto por US-24 S6) · una sola foto
para una variante que necesita varias (la variante se ve quieta, ya cubierto por US-24
S7) · un texto confirmado que después cambia en el material (queda confirmado hasta que
Harvi lo cambie; no se resincroniza solo).

## §6 Supuestos

| Se supone | Por qué hace falta | Si es falso, se rehace |
|---|---|---|
| Los tres rubros de AC-10 son de la tabla de rubros y con acciones distintas (por ejemplo `restaurante` con reserva, `taller-mecanico` con presupuesto y `psicologia` con turno) | AC-4 del ticket pide "tres rubros inventados distintos" | Solo los fixtures de US4 |
| Los textos que escriben los agentes son los del material del cliente, ordenados y resumidos, nunca inventados; lo que falta queda como faltante | La constitución prohíbe texto de relleno y testimonios o preguntas inventadas | FR-004 y AC-4 |
| La marca de "a medida" vive en la composición y en el informe del sitio; la cotización la hace Harvi por fuera | ADR-0032 §5 dice "se cotiza" sin definir cómo | FR-008 |
| El consumo de tokens de AC-11 se mide con el conteo de la sesión, sin instrumentación nueva | ADR-0040 fija topes pero no cómo se miden | AC-11 |

## §7 Riesgos y decisiones abiertas

- **Quién elige las variantes (FR-001)** · decidido por el developer el 2026-12-13: la
  tabla por rubro y objetivo da la base y el agente solo ajusta variantes según el
  material, con motivo (opción C, sobre A "tabla fija" y B "agente").
- **El tamaño:** son cuatro historias (composición, contenido, sección a medida y los tres
  rubros). Se puede partir en dos: composición y sección a medida (US1 + US3), y contenido
  con los tres rubros (US2 + US4), que cierra la épica · lo decide el developer en el gate.
- **Zona crítica:** FR-006 hace entrar archivos del cliente al repo del sitio y FR-007
  cambia el brief: revisión de `security` antes del merge.
- **#112** (la ruta de `SITE_COMPOSITION`) queda resuelto o cambia de forma si el build
  lee la composición de un archivo del repo (FR-002).
