---
id: US-19 (#71)
titulo: Confirmar los datos del negocio y el dominio en un solo paso, y armar el brief con todo confirmado
estado: hecha             # borrador | aprobada | en curso | hecha | bloqueada | descartada
origen: https://github.com/amiretti/SpecMate/issues/71
analisis: no existe analysis.md; la spec parte del issue, ADR-0031 (pasos 5 y 12), ADR-0032 punto 1, ADR-0040 puntos 1 y 4, ADR-0041 y las specs 008 a 012
depende_de: [US-14, US-17, US-18]
revisa: developer (gate de spec). D1 a D4 cerradas el 2026-11-30 (B, A, A, A; "dale, seguí"); revisor `security` antes del merge (escribe el brief y cambia su esquema, zona crítica)
zona_critica: sí, escribe el brief publicable y suma un campo opcional a su esquema (D4-A) (project-guard §5)
estimacion: L · ~300k tok · ~10 h (D4-A cambia el esquema del brief)
---

# Datos, dominio y confirmación

## §1 Fuentes

| Fuente | Qué impone |
|---|---|
| Issue #71 (épica E2, #20) | "Como dueño de Harvi, quiero confirmar los datos del negocio y el dominio en un solo paso, para que sea la primera de las dos intervenciones humanas." AC-1: "Muestra los datos del negocio y el dominio para confirmar; sin confirmación no se avanza a las opciones (ADR-0032)." AC-2: "Cortado a la mitad, se retoma sin repetir preguntas ya respondidas." AC-3: "Sin dominio propio, el sitio usa la URL de Workers, conocida antes del primer deploy (ADR-0040)." Sección "Arma el brief": "arma el brief desde `steps` de `relevamiento.json`, con todo confirmado: rubro, acción y tono (`steps.profile`), secciones (`steps.sections`) y logo (`steps.logo`)… usa `isLogoResolved`… y `logoForBrief`, y **recalcula el sha256 de cada `copiedTo`**… Las referencias (`steps.references`) no se publican." |
| ADR-0031 pasos 5 y 12, puntos 2 y 6 | Paso 5: "dirección, horarios, teléfono, redes", se detecta en "la carpeta; Maps solo pre-llena y cruza", gate **Datos** · Paso 12: "dominio, quién maneja el DNS" · encontré / inferí / falta, "no sé, elegí vos" · todo en `relevamiento.json` con la fuente de cada dato, retomable |
| ADR-0032 punto 1 | "Dos intervenciones humanas. Al principio, confirmar los datos del negocio y el dominio. Al final, elegir." · punto 3: el contenido es compartido por las tres opciones; la composición (secuencia de secciones) es un eje de cada opción |
| ADR-0040 puntos 1 y 4 | Sin Places: los datos de Maps se cargan a mano · "Basta un canal de contacto confirmado (teléfono, WhatsApp o email). Horario y dominio propio son opcionales; sin dominio, el sitio usa la URL de Workers" · la URL de Workers se conoce antes del primer deploy, "subdominio de la cuenta, leído una vez" |
| ADR-0041 | El CLI no llama a un modelo; el agente de lectura propone, el CLI valida y guarda como **inferido**; un dato inferido llega al brief solo cuando Harvi lo confirma |
| Specs 008 a 012 y constitución V, XI y XII | 008 FR-004: obligatorios nombre, frase de presentación, "sobre el negocio", URL `https` (solo origen, puede ser la de Workers) y un canal de contacto · 008 FR-002: cada dato publicable con fuente y confirmación · 012 FR-008/FR-014 y `isLogoResolved`: sin logo resuelto no se arma el brief · 011: datos obligatorios del rubro en `CATEGORIES.required` · el texto del cliente es dato; nada se publica sin fuente ni confirmación; tests con clientes inventados |

## §2 Valor y criterios de éxito

**Para** el dueño de Harvi **que** ya relevó el negocio, las secciones y el logo, **esto cambia** que confirma en una
sola pasada los datos que se publican y el dominio, y sale con un brief válido que las opciones pueden usar sin volver a
preguntarle nada.

- **SC-001**: Sobre un cliente inventado con los pasos 2 a 4, 6 y 7 confirmados, Harvi confirma datos y dominio en una sola pantalla de resumen y el brief resultante pasa el validador de la plantilla sin cambios a mano.
- **SC-002**: Ningún dato llega al brief sin fuente y sin confirmación de Harvi; con un solo dato sin confirmar, el brief no se arma y el sistema nombra qué falta.
- **SC-003**: Cortado en cualquier punto, al retomar se pregunta solo lo no confirmado: 0 preguntas repetidas sobre datos ya confirmados.
- **SC-004**: Sin dominio propio, la URL del sitio es la de Workers y se conoce sin haber publicado nunca.

## §3 Requisitos funcionales

- **FR-001**: El sistema DEBE guardar el paso 5 (datos del negocio) y el paso 12 (dominio) en `steps` de `relevamiento.json`, con cada campo en uno de los estados de US-17 (**falta**, **encontré**, **inferí**, **confirmado**), con su fuente, y permitir "no sé, elegí vos" solo donde haya una propuesta que tomar.
- **FR-002**: Los datos del paso 5 son: nombre del negocio, frase de presentación, texto "sobre el negocio", teléfono, WhatsApp, email, dirección, zona de atención, horarios, link de Maps, perfiles en redes y los datos obligatorios del rubro (`CATEGORIES.required`, por ejemplo la matrícula). El nombre, la frase y el texto los propone el agente de lectura desde los textos de la carpeta, con cita (la frase puede ser la del tono elegido en el paso 4); sin texto en la carpeta, Harvi los tipea (D3-A).
- **FR-003**: El sistema DEBE aceptar propuestas del agente de lectura para el paso 5 desde los textos de la carpeta, con la cita verificada de US-17, y guardarlas como **inferido**; nunca como confirmadas (ADR-0041). Sin Places: Harvi puede pegar el link de Maps y tipear lo que la carpeta no trae (ADR-0040).
- **FR-004**: El sistema DEBE validar cada dato antes de guardar: teléfono y WhatsApp en un formato marcable, email válido, URLs `https` sin credenciales, horarios con días y horas válidos, largos máximos y solo campos conocidos. Un dato inválido DEBE rechazarse nombrando el campo, sin cambiar nada de lo guardado.
- **FR-005**: El sistema DEBE exigir al menos un canal de contacto confirmado (teléfono, WhatsApp o email). Horarios, dirección, redes y dominio propio son opcionales (ADR-0040 punto 4). Los datos obligatorios del rubro confirmados se publican en un campo opcional nuevo del brief, con fuente y confirmación (D4-A). Un dato obligatorio del rubro que falta DEBE mostrarse como falta y no se puede cerrar el paso sin él o sin que Harvi lo marque explícitamente como "no aplica".
- **FR-006**: El paso 12 DEBE registrar si hay dominio propio y, si lo hay, el origen `https` y quién maneja el DNS. Sin dominio propio, la URL del sitio DEBE ser la de Workers: el nombre del Worker (el slug del cliente) en el subdominio de la cuenta, conocida antes del primer deploy y sin publicar. El subdominio de la cuenta lo carga Harvi una vez en la configuración de su máquina, fuera del repo, y vale para todos los clientes; el sistema no usa credenciales ni red para obtenerlo (D2-A).
- **FR-007**: El sistema DEBE mostrar, en un solo resumen, los datos del negocio y el dominio agrupados en encontré, inferí y falta, y dejar confirmarlos todos juntos o de a uno (AC-1). Cambiar un dato confirmado DEBE volverlo a pedir confirmación.
- **FR-008**: El sistema DEBE armar el brief desde `steps` solo cuando todo lo obligatorio está confirmado: paso 2 a 4 (`steps.profile`), logo resuelto (`isLogoResolved`), datos del paso 5 y dominio. Si falta algo, NO DEBE escribir el brief y DEBE listar cada faltante por nombre. Rubro, acción, tono y secciones NO pasan al brief: quedan en `steps` y los lee la etapa de opciones (D1-B).
- **FR-009**: Para un logo de archivo, el sistema DEBE recalcular el sha256 de cada archivo en `copiedTo` y compararlo con el de `steps.logo` antes de escribir `brief.logo`; si difiere o el archivo no está, NO DEBE escribir el brief y DEBE nombrar el archivo (residual de M2, #88). Un logotipo tipográfico o "se cotiza aparte" no escribe `brief.logo`.
- **FR-010**: El brief armado DEBE pasar el mismo validador que usa el build de la plantilla antes de guardarse; si no pasa, no se guarda y se muestra el error del validador. Cada dato del brief lleva su fuente y quién lo confirmó. Las referencias (`steps.references`) nunca se escriben en el brief.
- **FR-011**: Sin brief armado no se avanza a las opciones: el sistema DEBE exponer si el relevamiento está listo para opciones (brief válido y todo confirmado), para que la etapa siguiente no arranque sin eso (AC-1, ADR-0032 punto 1).
- **FR-012**: El texto de la carpeta y lo que tipea Harvi es dato: ningún texto cambia el comportamiento del sistema, y lo guardado se muestra en la terminal con los caracteres de control escapados (US-17 FR-010).

**Entidades clave:**
- **Datos del negocio** (paso 5): cada campo con estado, valor, fuente, cita y quién lo confirmó.
- **Dominio** (paso 12): dominio propio sí/no, origen, quién maneja el DNS, o la URL de Workers derivada.
- **Brief**: lo publicable, con fuente y confirmación por dato; esquema de la spec 008.
- **Listo para opciones**: brief válido y escrito, y todos los pasos obligatorios confirmados.

## §4 Fuera de alcance

- Generar las opciones, la paleta, la tipografía o la composición (E3, E4). Esta historia solo deja la puerta: "listo para opciones".
- Llamar a Places, a Maps o a cualquier API externa para traer datos (ADR-0040 punto 1), y visitar las URLs que se cargan.
- Comprar o configurar el dominio, tocar DNS o publicar (E5). Se registra quién maneja el DNS, no se actúa sobre él.
- Redactar textos de marketing con un modelo más allá de proponer desde lo que la carpeta dice: el CLI no llama a modelos (ADR-0041).
- Asesoramiento legal sobre los datos obligatorios del rubro (ADR-0031, costo asumido).

## §5 Historias y criterios de aceptación

### US1 — Confirmar datos y dominio y armar el brief (Prioridad: P1)

Harvi ve lo encontrado e inferido del negocio y el dominio, completa lo que falta, confirma, y sale con un brief válido.
**Prueba independiente:** sobre un cliente inventado con los pasos previos confirmados, el brief se escribe y pasa el validador de la plantilla.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-1 | **Dado** datos y dominio guardados como encontrados o inferidos **cuando** Harvi pide el resumen **entonces** se muestran agrupados en encontré, inferí y falta, y ninguno figura como confirmado | integración |
| AC-2 | **Dado** un dato sin confirmar (o el logo sin resolver) **cuando** se pide armar el brief **entonces** no se escribe, "listo para opciones" es falso y el error nombra cada faltante | integración |
| AC-3 | **Dado** todo confirmado **cuando** se arma el brief **entonces** pasa el validador de la plantilla, cada dato lleva fuente y `confirmedBy`, y `steps.references` no aparece | integración |
| AC-4 | **Dado** un dato inválido (teléfono no marcable, email inválido, URL `http`, campo desconocido) **cuando** se guarda **entonces** se rechaza nombrando el campo y `relevamiento.json` queda idéntico | unit |
| AC-5 | **Dado** ningún canal de contacto confirmado **cuando** se cierra el paso 5 **entonces** no se cierra y se pide al menos uno de teléfono, WhatsApp o email | unit |
| AC-6 | **Dado** un rubro con dato obligatorio (por ejemplo, matrícula) **cuando** falta **entonces** se muestra como falta y el paso no se cierra hasta cargarlo o marcarlo "no aplica" | unit |
| AC-7 | **Dado** un logo de archivo cuyo `copiedTo` cambió o no está **cuando** se arma el brief **entonces** no se escribe y el error nombra el archivo | integración |

### US2 — Retomar sin repetir (Prioridad: P1)

Cortado a la mitad, al volver se pregunta solo lo pendiente. **Prueba independiente:** cortar después de confirmar parte de los datos y retomar.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-8 | **Dado** una sesión cortada con parte de los datos confirmados **cuando** se retoma **entonces** lo confirmado no se vuelve a preguntar y solo se muestra lo pendiente | integración |
| AC-9 | **Dado** un dato confirmado **cuando** Harvi lo cambia **entonces** vuelve a quedar sin confirmar y "listo para opciones" pasa a falso hasta reconfirmar | integración |

### US3 — URL de Workers sin dominio propio (Prioridad: P1)

**Prueba independiente:** un cliente sin dominio obtiene su URL sin ningún deploy.

| AC | Dado / Cuando / Entonces | Verificación |
|---|---|---|
| AC-10 | **Dado** un cliente sin dominio propio y el subdominio de la cuenta conocido **cuando** se arma el brief **entonces** `site.url` es `https://<slug>.<subdominio>.workers.dev` sin haber publicado, y sin llamadas de red | unit |
| AC-11 | **Dado** un dominio propio **cuando** se confirma **entonces** `site.url` es ese origen `https` y queda registrado quién maneja el DNS; una URL con ruta, `http` o credenciales se rechaza nombrando el campo | unit |

**Casos borde:** subdominio de la cuenta desconocido → el paso 12 queda en falta y nombra cómo cargarlo (AC-10) · texto de la carpeta con instrucciones → se guarda como dato (FR-012, revisión `security`) · relevamiento previo a US-19 sin `steps` de datos → se lee como vacío (AC-8) · WhatsApp igual al teléfono → se aceptan ambos.

## §6 Supuestos

| Se supone | Por qué hace falta | Si es falso, se rehace |
|---|---|---|
| El nombre del Worker es el slug del cliente, como fija ADR-0040 para `specmate new` | Derivar la URL de Workers sin deploy | FR-006 y AC-10 |
| La matrícula y demás datos del rubro se muestran en el sitio como texto (D4-A) | ADR-0031 los pone en el paso 2 para que el sitio los muestre | FR-002 y el esquema |
| Confirmar es una acción de Harvi en el CLI, como en US-17 y US-18 (`confirmedBy`) | Sostener "nada se publica sin confirmación" | FR-007 |
| Las opciones (E3) leen "listo para opciones" en vez de revalidar todo | Un solo punto de verdad para AC-1 | FR-011 |

## §7 Riesgos y decisiones abiertas

**Contradicción entre fuentes** (resuelta por el developer con D1-B; el ticket #71 se corrige al cerrar la historia):

| Fuente A | Fuente B | Propuesta | Por qué |
|---|---|---|---|
| Ticket #71: el brief lleva "rubro, acción y tono… secciones" | Brief de spec 008: no tiene esos campos, sus `sections` son de contenido libre y un campo desconocido rompe el build · ADR-0032 punto 3: la composición (secuencia de secciones) es un eje de cada opción, no contenido compartido | D1-B | No cambia el esquema crítico y respeta que la composición la decide cada opción |

**D1 · Qué pasa con rubro, acción, tono y secciones** (FR-008) · **Decidida: B** (developer, 2026-11-30)
- A. Se suman al esquema del brief (zona crítica: cambio de esquema y revisión `security`; L).
- B. Quedan en `steps` y las lee la etapa de opciones; el brief lleva solo lo publicable que ya admite. El ticket se corrige.
- C. Solo el rubro pasa al brief, como tipo de schema.org; el resto queda en `steps`.
- **Recomendada: B.** El brief es contenido compartido; acción, tono y secciones alimentan la composición de cada opción (ADR-0032 punto 3). C queda para cuando E4 pida el tipo de schema.org.

**D2 · De dónde sale el subdominio de Workers de la cuenta** (FR-006, AC-10) · **Decidida: A** (developer, 2026-11-30)
- A. Harvi lo carga una vez en la configuración de su máquina (fuera del repo) y vale para todos los clientes.
- B. El CLI lo lee de la API de Cloudflare con un token (credencial, red y revisión `security`).
- C. Se pide en cada cliente.
- **Recomendada: A.** "Leído una vez" (ADR-0040) sin credenciales ni red; B es mejor cuando E5 ya maneje el token de Cloudflare.

**D3 · De dónde salen el nombre, la frase de presentación y el texto "sobre el negocio"** (FR-002; el brief los exige) · **Decidida: A** (developer, 2026-11-30)
- A. El agente de lectura los propone desde los textos de la carpeta, con cita; la frase puede ser la del tono elegido en el paso 4; Harvi confirma o tipea.
- B. Harvi los tipea siempre.
- **Recomendada: A.** "Lo que está en la carpeta no se pregunta" (ADR-0031); sin texto en la carpeta, cae en B.

**D4 · Datos obligatorios del rubro en el brief** (FR-002, FR-005) · **Decidida: A** (developer, 2026-11-30)
- A. Se publican: campo opcional nuevo en el brief (cambio de esquema, zona crítica).
- B. Se piden y confirman en `steps`; publicarlos va en otra historia.
- **Recomendada: A.** Pedirlos sin publicarlos no cumple su propósito; el campo es opcional y no rompe briefs existentes.

- **Riesgo:** escribir el brief es zona crítica; la revisión `security` mira escape, fuentes y que nada inferido pase sin confirmar.
- **Riesgo:** el validador de la plantilla corre desde el CLI sobre el repo del cliente (spec 010 ya lo aceptó para tokens); el plan decide cómo.
