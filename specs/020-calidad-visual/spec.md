---
id: US-27
titulo: Que un sitio armado con la biblioteca se vea diseñado para ese negocio
estado: hecha             # PR #127, #128 y #129; AC-10 y AC-15 aprobados por Harvi (2026-12-31)
origen: https://github.com/amiretti/SpecMate/issues/125
analisis: no requerido (el estado actual sale de los tres sitios de T013 de US-25 y de la captura de taller-demo)
depende_de: [US-25]
revisa: developer (Harvi)
zona_critica: sí — el esquema del brief (FR-002, FR-003; project-guard §5)
estimacion: ~1,3M tok · ~5 sesiones · ~2.500 líneas (plan)
---

# US-27 · Calidad visual de la biblioteca de secciones

## §1 Fuentes

| Fuente | Qué impone |
|---|---|
| `#125` | Los 10 criterios aprobados por el developer (2026-12-30), en dos entregas: piloto en `taller-demo` y extensión. "La entrega 2 no arranca sin la aprobación de la 1" |
| Developer, T013 de US-25 | `taller-demo` pasa los 8 controles y "deja mucho que desear en la parte estética"; "es fundamental la parte visual" |
| `ADR-0030` | `script-src 'none'`, nada inline, fuentes autoalojadas, WCAG 2.2 AA, peso |
| `ADR-0032 §3, §4` | Una variante se parametriza "solo por tokens y contenido"; la biblioteca "es el activo principal del producto" |
| `ADR-0033` | Todo loop es acotado |
| `ADR-0042 §8, §10` | Las ADR mandan sobre las skills; los sitios de referencia no entran en `templates/site`; nada del cliente sale a un servicio |
| Spec 013, D1-B | El rubro, la acción, el tono y el diferencial **no se publican**. FR-002 y FR-003 lo cambian en parte: ver §7 |
| US-24, L9 | "Cada vez que una sección lo permita, se usa uno de estos cinco recursos" de scroll. FR-007 lo limita: ver §7 |
| Constitución XI y XII | Nada inventado sobre el negocio; ningún dato de un cliente real en el repo |

## §2 Valor y criterios de éxito

**Para** Harvi **que** hoy tendría que rehacer a mano un sitio antes de mostrarlo, **esto cambia** que lo que arma
`/construccion` se pueda mostrar a un cliente como está.

- **SC-001**: Harvi aprueba lo visual de los tres sitios de prueba, a 360 y 1280 px, sin tocar HTML ni CSS de un sitio.
- **SC-002**: cada entrega llega a esa aprobación en 2 vueltas o menos.
- **SC-003**: los 8 controles pasan en los tres sitios y Lighthouse no baja de los umbrales de ADR-0030.

## §3 Requisitos funcionales

- **FR-001**: La portada DEBE mostrar, sin bajar, qué ofrece el negocio, su diferencial, un botón de contacto y un
  elemento visual, con foto confirmada o sin ella.
- **FR-002**: El diferencial confirmado en el relevamiento DEBE llegar al sitio con su fuente y quién lo confirmó. Sin
  un diferencial confirmado, el sitio no muestra ninguno.
- **FR-003**: El botón principal DEBE decir la acción confirmada (reservar, pedir presupuesto, visitar) y llevar a un
  dato de contacto confirmado, o a la ubicación si la acción es visitar.
- **FR-004**: Cada página DEBE tener una sola sección que domina, y es la del diferencial.
- **FR-005**: Dos secciones seguidas NO DEBEN compartir a la vez estructura, fondo y escala.
- **FR-006**: El color secundario confirmado DEBE usarse sin bajar y en la acción principal, siempre con su pareja de
  contraste.
- **FR-007**: El framework DEBE tener recursos de movimiento **disponibles, nunca obligatorios** (tarjetas que se apilan,
  tarjetas que se deslizan, pin and scrub, foto que crece, texto que se ilumina) y usarlos solo cuando la sección tiene
  contenido para lucirlos. Una página puede no usar ninguno. Si usa varios, no repite el mismo ni los pone en dos
  secciones seguidas. Con movimiento reducido, o en un navegador que no lo soporta, la página queda completa.
- **FR-008**: Una sección con un solo dato DEBE verse terminada, sin agregar contenido.
- **FR-009**: Si no hay foto, el sitio DEBE usar un dibujo propio del rubro, genérico y marcado como decorativo. NUNCA
  puede simular ser el local, el equipo ni un trabajo del cliente. Un rubro sin dibujo usa un recurso tipográfico.
- **FR-010**: El menú DEBE llevar a Servicios, y un correo o un teléfono NO DEBE partirse a 360 px.
- **FR-011**: Un brief o una composición anteriores a este cambio DEBEN seguir construyendo.

## §4 Fuera de alcance

- Paletas y tipografías nuevas, y las tres opciones: son E3 (#21).
- JavaScript en el cliente, tipos de sección nuevos y secciones a medida.
- Imágenes generadas con un servicio pago, y fotos de stock o de las skills.
- Publicar el público o el tono del relevamiento.
- Activar los hooks de `impeccable` (ADR-0042 §7).

## §5 Historias y criterios de aceptación

### US1 — El taller se ve diseñado para un taller (Prioridad: P1, entrega 1)

Harvi abre `taller-demo` y lo mostraría a un cliente. **Prueba independiente:** se reconstruye ese sitio desde su
relevamiento, sin foto de portada, y se recorre entero.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-1 | **Dado** `taller-demo` sin foto de portada **cuando** se abre a 360×800 y a 1280×800 **entonces** el nombre, la frase, el diferencial, el botón principal y el dibujo del rubro están enteros en la primera pantalla | e2e |
| AC-2 | **Dado** un diferencial confirmado **cuando** se arma el brief **entonces** sale con `source` y `confirmedBy`; **y** sin confirmar, no sale ni se muestra | integración |
| AC-3 | **Dado** las acciones `quote`, `book` y `visit` **cuando** se construye **entonces** el botón dice esa acción y su enlace apunta a un dato confirmado; sin ese dato, no hay botón | integración, un caso por acción |
| AC-4 | **Dado** la página construida **cuando** se miden sus secciones **entonces** exactamente una está marcada como principal, y es la que muestra el diferencial | integración |
| AC-5 | **Dado** la página construida **cuando** se comparan las secciones de a pares seguidos **entonces** ninguno repite estructura, fondo y escala a la vez | integración |
| AC-6 | **Dado** los tokens de `taller-demo` **cuando** se abre la página **entonces** el color secundario aparece en la primera pantalla y en el botón principal, y toda pareja cumple AA | e2e y `a11y` |
| AC-7 | **Dado** movimiento reducido **cuando** se recorre la página **entonces** todo el contenido es visible y nada se mueve; **y** sin él ningún recurso se repite ni aparece en dos secciones seguidas | e2e |
| AC-8 | **Dado** un correo de 30 caracteres y un teléfono a 360 px **cuando** se abre Contacto **entonces** ninguno se parte ni hay scroll lateral; **y** el menú tiene un enlace a Servicios cuando la sección existe | e2e |
| AC-9 | **Dado** el piloto terminado **cuando** corren los 8 controles y `verify:section` sobre cada variante tocada **entonces** todos pasan y cada una suma 30 KB o menos | integración |
| AC-10 | **Dado** capturas a 360 y 1280 px en al menos 4 puntos del scroll **cuando** Harvi recorre el sitio **entonces** aprueba lo visual | manual — Harvi lo mostraría a un cliente |

**Casos borde:** negocio sin foto ni dibujo para su rubro (AC-1 con recurso tipográfico) · diferencial igual a la frase de
presentación (se muestra una sola vez) · un brief anterior, sin diferencial ni acción (sigue construyendo, AC-13).

### US2 — El resto de la biblioteca llega al mismo nivel (Prioridad: P2, entrega 2)

Cualquier composición sale al nivel del piloto. **Empieza solo con AC-10 aprobado.** **Prueba independiente:** se
reconstruyen `restaurante-demo` y `ferreteria-demo`.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-11 | **Dado** las 33 variantes **cuando** corre `verify:section` sobre cada una **entonces** todas pasan, y son 33 | integración |
| AC-12 | **Dado** cada tipo de sección con un solo ítem confirmado **cuando** se construye a 360 y 1280 px **entonces** no queda una tarjeta sola en una grilla de varias ni una columna vacía | e2e, los 11 tipos |
| AC-13 | **Dado** los briefs y composiciones de prueba actuales, sin los datos nuevos **cuando** se construyen **entonces** siguen pasando sin cambiarlos | integración |
| AC-14 | **Dado** `restaurante-demo` y `ferreteria-demo` reconstruidos **cuando** se miden **entonces** cumplen AC-1 y AC-3 a AC-9 | integración y e2e |
| AC-15 | **Dado** los tres sitios juntos **cuando** Harvi los recorre a 360 y 1280 px **entonces** aprueba lo visual de los tres y los ve distintos entre sí | manual |

## §6 Supuestos

| Se supone | Por qué hace falta | Si es falso, se rehace |
|---|---|---|
| Alcanza con dibujos para los tres rubros de prueba; los demás usan el recurso tipográfico | Dibujar toda la tabla de rubros multiplica el trabajo sin un cliente que lo pida | Se suman dibujos por rubro, sin tocar las variantes |
| Estructura, fondo y escala de una sección se pueden declarar y comparar | Sin eso, el ritmo (AC-5) solo se juzga a ojo | AC-5 pasa a ser parte de AC-10 y AC-15 |
| Las dos vueltas de SC-002 se cuentan desde la primera captura que ve Harvi | La crítica previa entre agentes no gasta su tiempo | Se ajusta el tope, sin tocar el diseño |

## §7 Riesgos y decisiones abiertas

- **Publicar el diferencial y la acción (FR-002, FR-003)** · **decidido por el developer
  (2026-12-31): se publican.** Hasta ahora se confirmaban en el relevamiento y se descartaban (D1-B): el sitio de la
  ferretería no dice que vende tornillos por unidad. Cambia el esquema del brief (zona crítica): lleva revisión de
  `security`.
- **Contradicción sobre el movimiento** · **decidida por el developer (2026-12-31): vale #125.**

  | Fuente A | Fuente B | Propuesta | Por qué |
  |---|---|---|---|
  | US-24 L9 y skill `scroll-motion`: un recurso "cada vez que una sección lo permita" | #125, criterio 7: uno por página como máximo | Vale #125 y se corrige la skill | Es lo más nuevo, y un solo momento principal pierde fuerza si todo se mueve |

- **La estética no se prueba con un test.** AC-1 a AC-9 evitan lo peor; quien decide es Harvi (AC-10, AC-15).
- **Las skills se contradicen entre sí y con el pedido:** `taste-skill` pide al menos ocho secciones y texto propio; acá la
  composición y el contenido salen del relevamiento. Mandan las ADR y esta spec.
- **`impeccable` baja un binario en su primer uso** (ADR-0042). El piloto puede hacerse sin él, leyendo sus guías.
- **Recursos de movimiento, ampliados** (developer, 2026-12-31, al ver el piloto): "podemos incluír por ejemplo para secciones
  como testimonios, cards con swipe, o que se apilan con el scroll, o bien un simple carrousel con lindos efectos [...]
  Tratemos de alternar para no poner siempre lo mismo... quizás también podamos usar pin and scrub para la sección de
  equipo que lo veo muy clásico"; y después: "no son mandatorias para todos los sitios, pero quiero que el framework los
  tenga como recursos y los pueda aplicar cada vez que lo crea necesario". Reemplaza el tope de un recurso por página (#125,
  criterio 7) en FR-007 y AC-7. El mapa y los enlaces sin subrayar sí valen para todos los sitios.
