# Plan de implementación: US-25, construcción del sitio desde el relevamiento

**Rama**: `105-construccion-sitio` | **Fecha**: 2026-12-13 | **Spec**: [spec.md](./spec.md) (aprobada 2026-12-13) | **Plan**: aprobado (2026-12-13, developer: "sí, aprobado")
**Artefactos**: este plan · [data-model.md](./data-model.md) (archivo de composición, pasos nuevos, `brief.custom`) ·
[contracts/cli.md](./contracts/cli.md) (comandos y propuestas por stdin) · [quickstart.md](./quickstart.md) (zona
crítica y AC-11 manual). Sin `research.md`: no hay librería ni enfoque que elegir; se repiten mecanismos que ya existen.

## Resumen

El CLI suma tres pasos: `compose` (composición), `content` (textos y fotos) y el brief los publica. La composición
base sale de una tabla sin modelo; un agente propone cambios de variante con motivo, y Harvi los confirma. El
resultado se escribe en `composition.json`, en la raíz del repo del sitio, y el build lo lee de ahí. Los textos y las
fotos los propone el `client-reader` por stdin, con cita verificada y foto elegida por número, y Harvi los confirma.
Una sección a medida vive en `src/sections/a-medida/` del cliente, marcada en la composición, con las mismas reglas
y una más: no puede tener texto literal. Sin dependencias nuevas, sin red, y el CLI sigue sin llamar a un modelo.

## Contexto técnico

`packages/cli` (TypeScript estricto, vitest, Clean Architecture ADR-0034) y `templates/site` (Astro 7, `node:test`,
Playwright). Se reusa:
- `parseComposition`, `loadComposition`, `hasSection` y `SECTION_IDS` (`src/lib/sections.ts`), y `parseRelevamiento`
  con `TEXT_LIMITS` (`src/lib/site.ts`): el esquema sigue viviendo solo en la plantilla, y el CLI lo importa como
  hace `node-site-brief.ts`.
- La verificación de citas de `profile propose` (`domain/quote.ts`, `text-safety.ts`) y la elección por número
  (`domain/choice.ts`).
- El patrón de copia en dos fases `stage`/`commit` del logo (`node-site-brand.ts`).
- `buildBrief` (`domain/brief.ts`) y `RelevamientoStore.writeSteps`.
- `section-rules.mjs` y `verify-section.mjs`.

**Tokens (IX):** el CLI no consume tokens. Los agentes gastan en dos momentos: la propuesta de contenido y el ajuste
de variantes. SC-003 se mide en US4.

## Constitution Check (pasa)

- I ✅ sin dependencias nuevas.
- IV ✅ rojo primero: un test por regla y uno por comando que se toca.
- V ✅ el material del cliente es dato, citado y escapado.
- VI ✅ una propuesta inválida no escribe nada, y una sección a medida que falla rompe el build.
- VII ✅ sin red.
- IX ✅ lo determinista es código: la tabla base, la validación, la copia y el build.
- XI ✅ todo texto o foto publicados llevan `source` y `confirmedBy`.
- XII ✅ los tres rubros son inventados.

**Zona crítica (§5): sí.** Cambia el esquema del brief (`custom`, y `team`/`gallery`/`prices`/`testimonials`
escritos por el CLI) y entran archivos del cliente al repo del sitio. Pide 100 % de ramas, un test por campo
publicable y revisión `security` bloqueante. **Bloqueos (§7):** ninguno. **RFC: no**, porque
`composition.json` es la "lista ordenada de secciones" de ADR-0040 §3 que E3 envolverá en una opción, y la copia
de fotos repite el precedente del logo.

## Decisiones (para el gate)

1. **Tabla base.** `domain/composition.ts` define el orden y los tipos desde `steps.sections`, ya confirmados por
   rubro en US-18, más horarios, ubicación y contacto del paso de datos. La variante base de cada tipo sale de una
   tabla por objetivo (`goal.action`): por ejemplo, `quote` lleva `contact/Banda` y `book` lleva `hero/Centrada`. Lo
   que no figura usa `Clasica`. Cada variante lleva su motivo, como "objetivo: presupuesto".
2. **Ajuste del agente (opción C).** `compose propose` recibe `{type, variant, reason}` por stdin. El CLI rechaza
   lo siguiente:
   - un tipo fuera de la composición;
   - una variante sin archivo en el `src/sections/` del sitio;
   - un motivo vacío o de más de 200 caracteres.

   Lo propuesto queda `found` hasta que Harvi corre `compose confirm`. `compose set|order|remove` son los ajustes
   manuales de ADR-0032 §5.
3. **`composition.json`** en la raíz del repo del sitio, versionado: `{ "$schemaVersion": 1, "sections": [{ "key",
   "reason", "custom"? }] }`. Lo valida `parseComposition` de la plantilla. El build lo lee por defecto, y
   `SITE_COMPOSITION` queda solo como override de tests y variantes (resuelve el sentido de #112).
4. **Sección sin datos (FR-003).** `compose` rechaza una sección cuyo `hasSection` es falso con el brief armado. El
   build sigue sin pintarla, como hoy.
5. **Contenido.** `content propose` recibe por stdin las secciones libres, el equipo, los precios, los testimonios y
   las fotos, cada uno con `source` del inventario y `quote` (ver contrato).
   - **A diferencia de `profile`, una cita que no está en el archivo rechaza el ítem**, no lo deja inferido.
   - El testimonio usa la misma guarda de plataformas y la misma forma de autor que `site.ts`.
   - Las fotos van por número del inventario, con `alt` y uso (equipo o galería). Se copian al confirmar como
     `src/assets/photos/<uso>-<sha8>.<ext>`, con el sha256 del inventario y sin seguir links. Se avisa si la
     resolución es baja.
   - "Sobre el negocio" sigue en el paso de datos de US-19.
6. **Sección a medida.** `src/sections/a-medida/<Nombre>.astro`, en la composición como `a-medida/<Nombre>` con
   `custom: true`. Su contenido sale de `brief.custom.<Nombre>` (título más texto o lista, con procedencia).
   - Pasa las mismas reglas y además una nueva, `literal text`: un texto escrito en la sección falla (también en `{}`, constantes,
     atributos y CSS; T010 M4), así no hay copy sin fuente.
   - `verify:section` la acepta con `--from`.
   - Si falta la marca o se marca un tipo de biblioteca, el build falla nombrándola.
   - **"El informe del sitio" de la spec es lo que imprime `compose`**: "a medida · se cotiza". El informe de
     `verify` llega en E5.
7. **Tres rubros (US4).** `restaurante` (`book`), `taller-mecanico` (`quote`) y `ferreteria` (`visit`), con
   acciones distintas. Esto corrige el ejemplo de §6 de la spec, que repetía `book`. Cada uno tiene una carpeta de
   cliente inventada y propuestas de agente fijas en `packages/cli/test/fixtures/rubros/`. El flujo completo corre en
   el e2e (una sola instalación para los 3) y termina en `npm run controls`.
8. **Skill `construccion`** (`/construccion <slug>`): lanza el `client-reader` para el contenido, propone el ajuste
   de variantes y le pregunta a Harvi solo lo que falta. El `client-reader` sigue siendo de solo lectura y ahora
   también mira las fotos.

9. **Foto de portada del cliente** (developer, 2026-12-30: "sí"). La plantilla mostraba en todos los sitios su foto de
   ejemplo. Ahora `brief.image` es `{ file, alt }`, opcional, y sale de `cover` de `steps.content`, elegida por número
   como la galería. Sin portada confirmada el sitio no lleva foto en el hero ni imagen al compartir el enlace. `imageAlt`
   deja el paso 5: el alt va con su foto. Costo asumido: un repo de cliente creado con la plantilla anterior exige
   `image.alt` y no arma el brief con este CLI; todavía no hay ninguno publicado.

## Estructura

| Archivo | Cambio |
|---|---|
| `templates/site/src/lib/{sections,site}.ts`, `scripts/{site-env,sections-plugin}.mjs` | `composition.json`, `a-medida`, `brief.custom` |
| `templates/site/test/lib/section-rules.mjs`, `scripts/verify-section.mjs` | `a-medida` y la regla `literal text` |
| `packages/cli/src/domain/{composition,content}.ts`, `application/{compose,content}-step.ts` | Tabla, propuestas y confirmación |
| `packages/cli/src/infrastructure/node-site-{photos,composition}.ts`, `domain/brief.ts`, `cli/main.ts` | Copia de fotos, escritura de la composición, brief y comandos |
| `.agents/skills/construccion/`, `.agents/roles/client-reader.md` | Skill y contenido en la propuesta |
| `packages/cli/test/fixtures/rubros/`, e2e | Los tres rubros |
| `AGENTS.md` (CLI y plantilla), `src/sections/README.md` | Comandos, composición y sección a medida |

## Orden test-first y entregas (un PR por bloque)

| PR | Unidad | Rojo primero | Cubre |
|---|---|---|---|
| 1 | Composición | Base por rubro y objetivo; propuesta inválida no escribe; variante sin archivo, tipo repetido o sin datos falla nombrándolo; el build lee `composition.json`; un ajuste cambia solo la composición y `relevamiento.json` | FR-001 a FR-003 · AC-1 a AC-3 |
| 2 | Contenido y fotos | Sin fuente o con cita falsa se rechaza; guarda de plataformas y autor; foto por número copiada con nombre propio y sin links; brief con las cuatro listas y procedencia | FR-004 a FR-007, FR-010 · AC-4 a AC-7 |
| 3 | A medida | Marcada pasa los 4 controles; sin marca, con color suelto o con texto literal falla nombrándola | FR-008, FR-009 · AC-8, AC-9 |
| 4 | Tres rubros | Los 3 sitios construyen y pasan `controls`; todo lo publicado tiene fuente | FR-011 · AC-10, AC-11 |

El PR 2 lleva su propio commit de zona crítica para `security`. **Estimación actualizada:** ~1,3M tokens, ~5 sesiones
y ~2.800 líneas.
