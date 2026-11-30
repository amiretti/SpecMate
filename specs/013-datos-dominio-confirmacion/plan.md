# Plan de implementación: US-19, datos, dominio y confirmación

**Rama**: `071-datos-dominio-confirmacion` | **Fecha**: 2026-11-30 | **Spec**: [spec.md](./spec.md) (aprobada 2026-11-30) | **Plan**: aprobado (2026-11-30, developer: "dale, aprobado")
**Artefactos**: este plan · [data-model.md](./data-model.md) (forma de `steps.business`, `steps.domain`,
`brief.credentials` y el mapeo al brief) · [quickstart.md](./quickstart.md) (zona crítica). Sin `research.md`: no hay
librería ni enfoque que elegir. Sin `contracts/`: la interfaz son los comandos de abajo.

## Resumen

Dos pasos nuevos (`specmate data`, paso 5; `specmate domain`, paso 12) con el patrón de `profile`: encontré / inferí /
falta, confirmar de a uno o todo, "no sé, elegí vos". Un comando `specmate brief` arma el brief desde `steps` solo con
todo confirmado, recalcula el sha256 del logo, lo valida con el `parseRelevamiento` de la plantilla y lo escribe. El
esquema suma `brief.credentials` (D4-A). El `client-reader` propone también los datos del paso 5. Sin modelo en el CLI
(ADR-0041), sin red, sin dependencias nuevas.

## Contexto técnico

`packages/cli`, TypeScript estricto, Clean Architecture (`test/architecture.test.ts`) · vitest; integración con
`makeFixture` (`test/lib/client-fixture.ts`, cliente inventado) · `no-network.test.ts` prohíbe `fetch` y
`child_process`: el validador del brief se importa en proceso como `node-site-tokens.ts:14-30` · Windows primero.
Se reusa: `RelevamientoStore.readStep/writeSteps` (atómico), `FieldValue` y `confirmField`/`pickField` de
`business-profile.ts`, `parseProposal` + `quoteIn`, `textProblem`, `printable`, `isLogoResolved`, `logoForBrief`,
`parseSlug`, `CATEGORIES.required`. **Tokens (IX):** el CLI no consume; la propuesta del paso 5 va en la misma lectura
del `client-reader` (~1,5k tokens de salida más).

## Constitution Check (pasa)

I ✅ sin dependencias; subdominio en una variable de entorno, sin archivo de config · IV ✅ rojo primero, un test por
regla y uno por campo publicable · V ✅ el texto del cliente lo lee solo el subagente; el CLI valida con cita · VI ✅
brief incompleto o inválido: falla nombrando cada faltante, no escribe nada · VII ✅ sin red · IX ✅ · XI ✅ nada
inferido llega al brief; cambiar un dato lo desconfirma · XII ✅ fixtures inventados. **Zona crítica (§5): sí**, esquema
del brief y plantilla (100 % de ramas + test por campo publicable; revisión `security`). **Bloqueos (§7):** el del spike
E0 está levantado (US-06 #29 y US-08 #31 cerradas); la tabla de `project-guard` quedó vieja. **RFC: no** (ningún borde
nuevo: el import del validador ya lo fijó la spec 010).

## Comandos

```
specmate data <slug> [--clients <dir>]          muestra el paso 5: encontré / inferí / falta, y los datos del rubro
specmate data <slug> set <campo> <valor>        name|tagline|about|email|areaServed|mapsUrl|imageAlt|credential:<id>
specmate data <slug> phone|whatsapp <display> <e164>
specmate data <slug> address <calle> <localidad> <país> [--region <r>] [--postal <cp>]
specmate data <slug> hours add <etiqueta> <días> [<abre>-<cierra>] | hours clear
specmate data <slug> profile add|remove <url>
specmate data <slug> na credential:<id>         "no aplica", confirmado
specmate data <slug> confirm <campo>|all        confirma uno o todos los encontrados/inferidos (AC-1)
specmate data <slug> pick tagline               "elegí vos": la frase del tono elegido en el paso 4, delegada

specmate domain <slug>                          muestra el paso 12 y la URL resultante
specmate domain <slug> own <origen> --dns client|harvi|third-party
specmate domain <slug> workers                  usa la URL de Workers (necesita SPECMATE_WORKERS_SUBDOMAIN)

specmate brief <slug>                           arma, valida y escribe el brief; sin todo confirmado lista los faltantes
specmate brief <slug> --check                   solo dice si está listo para opciones (FR-011), sin escribir
```

Salidas como en 012: 0 hecho · 1 falló nombrando el campo, nada cambia · 2 uso. Todo texto guardado sale por
`printable`. `brief --check` sale 0 si está listo y 1 si no: es la puerta que E3 va a leer.

## Decisiones (para el gate)

1. **Subdominio de Workers en `SPECMATE_WORKERS_SUBDOMAIN`** (D2-A), como `SPECMATE_CLIENTS_DIR`. Se carga una vez con
   `setx`; la skill lo explica. Sin archivo de configuración nuevo (principio I).
2. **El brief se arma entero desde `steps`**: lo que ningún paso llena (`faq`, `sections` libres, `geo`,
   `allowedOrigins`, `exampleNotice`) no se copia del brief de ejemplo. Una historia futura que los llene los suma.
3. **Escritura del brief**: método nuevo `RelevamientoStore.writeBrief(siteDir, brief)`, mismo reemplazo atómico.
   Validación con un puerto `SiteBrief.validate(siteDir, relevamiento)` cuyo adaptador importa `src/lib/site.ts` del
   repo del sitio; si no exporta `parseRelevamiento`, falla con `SpecmateError`.
4. **`brief.credentials`** en la plantilla (D4-A): `BRIEF_KEYS`, parser `strict` con `SOURCED`, render en el pie. Las
   etiquetas salen de una tabla del CLI por id; el texto del cliente solo va en `value`.
5. **sha256 del logo** (FR-009): `SiteBrand.hash(siteDir, copiedTo)` lee el archivo copiado y lo compara con el de
   `steps.logo`; distinto o ausente → "el logo cambió: corré `specmate logo` otra vez", sin escribir.

## Estructura

| Archivo | Cambio |
|---|---|
| `templates/site/src/lib/site.ts`, componente del pie, `test/site.test.mjs` | `credentials` en el esquema y en el sitio |
| `packages/cli/src/domain/business-data.ts` | Campos, validación, confirmar/todo, no aplica, desconfirmar al cambiar |
| `packages/cli/src/domain/site-domain.ts` | Dominio propio o Workers, URL derivada |
| `packages/cli/src/domain/brief.ts` | Faltantes, mapeo `steps` → brief, etiquetas de datos del rubro |
| `packages/cli/src/domain/business-profile.ts` | `parseProposal` admite los campos del paso 5 |
| `packages/cli/src/application/{business-data,domain,brief}-step.ts` | Casos de uso |
| `packages/cli/src/application/ports.ts`, `infrastructure/*` | `StepName` suma `business` y `domain`; `writeBrief`; `SiteBrief`; `SiteBrand.hash` |
| `packages/cli/src/cli/main.ts`, `index.ts`, `AGENTS.md` | Comandos, ayuda, filas y variable nueva |
| `.agents/roles/client-reader.md`, `.agents/skills/relevamiento/SKILL.md` | Propuesta del paso 5; pasos 5 y 12, cierre con `brief` |

## Orden test-first y unidades

| # | Unidad | Rojo primero | Cubre |
|---|---|---|---|
| U1 | Esquema `credentials` | Confirmado se publica en el pie; sin confirmar no; clave de más falla; briefs viejos siguen pasando | D4-A |
| U2 | Paso 5 | Cada formato inválido falla nombrando el campo y no cambia nada; sin canal no cierra; dato del rubro falta / no aplica; confirmar todo; cambiar desconfirma; `pick tagline` | FR-001 a FR-005, FR-007 · AC-1, AC-4 a AC-6, AC-9 |
| U3 | Paso 12 | Propio con path/`http`/credenciales falla; Workers deriva la URL sin red; sin variable queda en falta | FR-006 · AC-10, AC-11 |
| U4 | Propuesta del paso 5 | Cita verificada → `found`; sin cita → `inferred`; no pisa confirmados | FR-003 |
| U5 | Brief | Faltantes listados y nada escrito; logo con sha256 distinto no escribe; todo confirmado pasa `parseRelevamiento`; sin `references`, `profile` ni `sections`; `--check`; retomar sin repetir | FR-008 a FR-011 · AC-2, AC-3, AC-7, AC-8 |
| U6 | Rol, skill, ayuda | `node tools/project.mjs claude --check`; la skill nombra los comandos | — |

Por cada comando que se toca (`profile propose`, `--help`) un test fija su comportamiento anterior.

**Quién escribe:** el lead, inline y en orden (U2 a U5 comparten `ports.ts` y `main.ts`). U1 y U5 van en **commits
propios** (zona crítica). Después, **`security`** a nivel máximo como verificador independiente sobre U1 y U5, y la
suite entera (`npm test`, ~6 min) una vez.

**Entrega:** ~1.600 líneas previstas, más de 400 → `ask-on-risk`: antes del primer PR te pregunto cadena o uno solo.
**Estimación:** L · ~300k tok · ~10 h (se mantiene).

## Riesgos abiertos

- **Cambio de esquema en la plantilla:** viaja a cada repo de cliente nuevo; los existentes siguen pasando porque el
  campo es opcional. Lo fija un test con el brief de ejemplo actual.
- **El CLI ejecuta `site.ts` del repo del cliente** (como 010): el repo es de Harvi; lo mira `security`.
- **Pendientes fuera del plan:** corregir el ticket #71 según D1-B y actualizar `project-guard` §7 al cerrar.
