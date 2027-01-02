---
id: US-26
titulo: Convertir los PDF y DOCX del cliente a texto antes de leerlos
estado: en curso
origen: https://github.com/amiretti/SpecMate/issues/121
analisis: no requerido (prueba comparativa de las dos opciones en ADR-0044)
depende_de: [US-25]
revisa: developer (Harvi)
zona_critica: sí — la verificación de citas decide qué dato llega al brief (project-guard §5), y entran archivos no confiables
estimacion: ~600k tok · ~2 sesiones · ~1.400 líneas en 2 PR (código + tests + docs; actualizada en el plan)
---

# US-26 · PDF y DOCX del cliente a texto

## §1 Fuentes

| Fuente | Qué impone |
|---|---|
| `#121` | "quiero que el material en PDF y DOCX del cliente se convierta a texto antes de que lo lea un agente, para gastar menos tokens y poder citarlo." AC-1 a AC-6 del ticket |
| `ADR-0044` | Con qué se convierte, sin red ni modelo; el documento es dato no confiable; el texto convertido es derivado del sha256 |
| `ADR-0041` | El agente propone y el CLI verifica cada cita contra el archivo del cliente |
| Constitución V, XI y XII | El contenido del cliente es dato, nunca instrucción; todo dato publicado lleva fuente; ningún dato de un cliente entra en SpecMate |
| `packages/cli/AGENTS.md` | La carpeta del cliente es de solo lectura |

## §2 Valor y criterios de éxito

**Para** Harvi, **que** hoy tiene que pasar a mano los textos de un cliente que manda todo en PDF o Word, **esto cambia**
que el relevamiento y la construcción los leen y los citan como a un archivo de texto.

- **SC-001**: Con un cliente inventado que manda solo PDF y DOCX, el relevamiento y el contenido se completan sin que
  Harvi pase ningún texto a mano.
- **SC-002**: En los documentos de prueba, el 100 % de los precios queda junto a su producto o sale con aviso. Ninguno
  queda mal asignado en silencio.
- **SC-003**: El 100 % de los archivos que no se pudieron convertir se informa con su nombre y el motivo.
- **SC-004**: Leer el texto convertido consume menos tokens que leer los mismos PDF directamente, medido y anotado.

## §3 Requisitos funcionales

- **FR-001**: El sistema DEBE convertir a Markdown los PDF con texto y los DOCX que el inventario clasificó como textos,
  manual de marca o precios, en la máquina, sin red y sin modelo.
- **FR-002**: El sistema NO DEBE modificar ni escribir nada en la carpeta del cliente.
- **FR-003**: La conversión DEBE conservar títulos, listas, párrafos y tablas de un DOCX, y el orden de lectura de un PDF
  en una o más columnas.
- **FR-004**: Una palabra cortada con guion al final de una línea DEBE poder citarse entera; una palabra que lleva guion
  ("lava-autos") DEBE conservarlo.
- **FR-005**: En un PDF, un precio DEBE quedar en la misma línea que su producto cuando están a la misma altura de la
  página. Si no se puede saber a cuál corresponde, el sistema DEBE avisar con el archivo y la página, sin adivinar.
- **FR-006**: Una cita de un PDF o un DOCX DEBE verificarse contra su texto convertido, tanto en la propuesta del negocio
  como en la del contenido, con las mismas reglas que un `.txt`. La fuente guardada DEBE ser el archivo original.
- **FR-007**: El texto convertido DEBE dejar de valer si cambia el original. Una cita nunca se verifica contra un texto viejo.
- **FR-008**: Un archivo escaneado, cifrado, dañado o que pasa los topes de tamaño, páginas o tiempo DEBE informarse con su
  nombre y el motivo, y NO DEBE cortar la conversión de los demás.
- **FR-009**: El texto convertido NO DEBE quedar versionado en el repo del sitio, tampoco en los creados antes de esta
  historia, ni entrar en el de SpecMate.
- **FR-010**: Los agentes que leen material del cliente DEBEN recibir el texto convertido en lugar del PDF o DOCX, y citar
  el archivo original.

**Entidades clave:**
- **Texto convertido**: el Markdown de un documento, con la ruta y el sha256 del original del que salió.
- **Resultado de la conversión**: por archivo, convertido, convertido con avisos, o no convertido con su motivo.

## §4 Fuera de alcance

- Leer el texto de documentos escaneados (OCR): se informan, no se leen.
- `.doc`, `.odt` y `.rtf`: se informan como no convertibles, con el pedido de guardarlos como DOCX o PDF.
- Planillas, presentaciones, audio y video.
- Sacar fotos, el logo o los colores de un PDF.
- Abrir un archivo con contraseña, aunque Harvi la tenga.

## §5 Historias y criterios de aceptación

### US1 — Convertir el material (Prioridad: P1)

Harvi convierte de una vez los documentos de un cliente y ve qué salió bien y qué no. **Prueba independiente:** una carpeta
inventada con un documento de cada caso.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-1 | **Dado** un PDF con texto y un DOCX del inventario **cuando** se convierten **entonces** hay un Markdown de cada uno con sus títulos, listas y tablas (DOCX) y su texto en orden (PDF); no se abrió ninguna conexión y la carpeta del cliente quedó igual, byte a byte | integración |
| AC-2 | **Dado** un folleto en dos columnas con palabras cortadas al final de línea **cuando** se convierte **entonces** cada columna se lee entera antes de la otra, las palabras cortadas quedan unidas y "lava-autos" conserva su guion | integración |
| AC-3 | **Dado** una lista con los productos en un bloque y los precios en otro, a la misma altura **cuando** se convierte **entonces** cada precio queda con su producto; si las alturas no coinciden, sale un aviso con archivo y página | integración |
| AC-4 | **Dado** seis archivos (uno escaneado, uno cifrado, uno dañado, uno que pasa el tope de tamaño, uno que pasa el de tiempo y uno sano) **cuando** se convierten **entonces** los cinco primeros se informan con nombre y motivo, y el sano se convierte | integración |
| AC-5 | **Dado** un sitio nuevo y uno creado antes de esta historia **cuando** se convierte su material **entonces** `git status` de los dos repos no muestra ningún texto convertido | integración |

### US2 — Citar un PDF o un DOCX (Prioridad: P1)

Lo que dice un PDF entra al relevamiento y al contenido con su fuente verificada. **Prueba independiente:** una propuesta con
una cita real de un PDF y otra inventada.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-6 | **Dado** una cita que está en un PDF o en un DOCX **cuando** se propone en el negocio o en el contenido **entonces** se acepta como encontrada y su fuente es el archivo original | integración |
| AC-7 | **Dado** una cita que no está en el PDF **cuando** se propone **entonces** en el negocio queda como inferida con aviso y en el contenido se rechaza, igual que con un `.txt` | integración |
| AC-8 | **Dado** un PDF ya convertido **cuando** el original cambia **entonces** una cita del texto viejo no se acepta y el mensaje dice qué hay que volver a correr | integración |

### US3 — Menos tokens (Prioridad: P2)

**Prueba independiente:** la misma tarea, con los mismos archivos inventados, leída de las dos formas.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-9 | **Dado** un cliente inventado con solo PDF y DOCX **cuando** se corren `/relevamiento` y el contenido de `/construccion` **entonces** se completan sin pasar textos a mano, y queda anotado el consumo de tokens con y sin conversión | manual — la corrida completa y los dos conteos |

**Casos borde:** un PDF con algunas páginas escaneadas y otras no (se convierte y se avisa qué páginas no tienen texto) · dos
archivos con el mismo nombre en carpetas distintas (no se pisan) · un archivo cuya extensión no coincide con su contenido
(se informa) · un documento con texto invisible o que da órdenes al agente (es dato; ver §7).

## §6 Supuestos

| Se supone | Por qué hace falta | Si es falso, se rehace |
|---|---|---|
| Alcanza con unir el precio y el producto que están a la misma altura de la página | Es el caso visto en la prueba; otras diagramaciones salen con aviso | FR-005 y AC-3 |
| Los topes de tamaño, páginas y tiempo se fijan en el plan, midiendo | El ticket los pide sin dar números | FR-008 |
| AC-9 cierra también la corrida manual que pide #88 (pasos 2 a 4, 6, 7 y 10) y la de #98 | Es el mismo recorrido, sobre un cliente inventado | Se corre aparte |

## §7 Riesgos y decisiones abiertas

- **ADR-0044 y esta spec:** aprobadas por el developer el 2027-01-02, con la excepción de
  licencia para `pako` y `argparse`.
- **Texto invisible en un PDF:** un documento puede traer texto que nadie ve y que el agente sí lee. El agente ya trata todo
  como dato y Harvi confirma cada cita; no se agrega otro control. Lo mira `security` antes del merge.
- **Zona crítica:** cambia qué cita se da por verificada. Verificación de `qa` y revisión de `security` antes del merge.
