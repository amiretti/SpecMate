---
spec: spec.md
plan: plan.md
estimacion_total: ~400k tok · ~2-3 sesiones
---

# Tareas: US-22, equipo, galería, precios y testimonios en el brief

**Escribe**: el lead, inline y en orden: T001 a T004 comparten `templates/site/src/lib/site.ts`, así que no hay
unidades disjuntas para escritores en paralelo. **Verifica**: `security`, nivel máximo, sobre toda la rama (T006), y
`qa` con una sola corrida completa (T007).
**Estado**: T001 a T007 hechas. Historia cerrada (ver Cierre al final).

Formato: `- [ ] T### [P] [US#] <entregable> — <ruta> · cierra: AC-n · nivel: <…> · est: <…> · verifica: <comando>`.
Todas van con test primero (constitución IV). Plantilla: `npm test --prefix templates/site` (o el archivo con
`node --test`); CLI: `npm test -w @specmate/cli`; lint: `npx biome check .` en la plantilla y
`npm run lint -w @specmate/cli`. Topes y formas: [data-model.md](./data-model.md).

## Fase 1 · Base (bloquea al resto)

- [x] T001 [US3] Topes (U1, **commit propio**, zona crítica): `TEXT_LIMITS` exportada en `site.ts` con la tabla de
  `data-model.md` ("`name.text` 60", "`tagline.text` 120", "`about.text` 1000", "`sections[].title` 80",
  "`sections[].body` 1000", "`sections[].items[]` 120", "`faq[].question` 160", "`faq[].answer` 600",
  "`credentials[].label` 60", "`credentials[].value` 120", "`hours[].label` 60", "`areaServed[].name` 80",
  "`address.street` 120", "`address.locality` / `region` 80", "`address.postalCode` 20", "`address.country` 60",
  "`contact.*.display` 30", "`logo.alt` / `image.alt` 160", "`exampleNotice` 200"); conteo en grafemas
  (`Intl.Segmenter`) sobre el texto recortado; error `relevamiento: "<ruta>" has <n> characters (max <tope>)`; los 3
  ejemplos y los fixtures siguen construyendo; los topes del CLI (`imageAlt` hoy 280, `areaServed`, credenciales)
  quedan ≤ a los de la plantilla y un test del CLI compara ambas tablas — `templates/site/src/lib/site.ts`,
  `templates/site/test/brief-limits.test.mjs`, `packages/cli/src/domain/business-data.ts`,
  `packages/cli/test/text-limits.test.ts` · cierra: AC-7, AC-8 (FR-007, D3) · nivel: máximo · est: 60k · 90 min ·
  verifica: `node --test templates/site/test/brief-limits.test.mjs` y `npm test -w @specmate/cli`
  · **hecha** en `44d9461`: rojo 24/27 (tests contra `site.ts` base), verde 27/27; plantilla 919 tests (918 pass, 1
  skip, 0 fail, 714 s); CLI 788 pass, 2 skip; lint y `astro check` limpios · revisión nativa: `medium`, declinada

## Fase 2 · US4 (P1): ningún texto publicado sin fuente (#72)

- [x] T002 [US4] `image.alt` como dato (U2, **commit propio**: cambia un contrato que consume el CLI): `brief.image`
  pasa a `strict(['alt', ...SOURCED])` con `required`; sin `confirmedBy` o sin `source` falla nombrando
  `brief.image.*`; confirmado se publica igual que hoy; `buildBrief` escribe `image: { alt, source, confirmedBy }` con
  la procedencia de `imageAlt`; los 3 ejemplos y los fixtures llevan la procedencia; `exampleNotice` documentado como
  texto de la plantilla fuera de XI (su tope ya lo puso T001); un test fija el comportamiento anterior de
  `specmate brief` y de `specmate data set imageAlt` — `templates/site/src/lib/site.ts`,
  `templates/site/src/data/examples/*.relevamiento.json`, `templates/site/test/fixtures/sites/*.mjs`,
  `templates/site/test/brief-image.test.mjs`, `packages/cli/src/domain/brief.ts`, sus tests · cierra: AC-9 (FR-009,
  D1, D2) · nivel: máximo · est: 50k · 75 min · verifica: `npm test -w @specmate/cli` y
  `node --test templates/site/test/brief-image.test.mjs`
  · **hecha** en `85d0925`: rojo 5/9 en la plantilla y 5 en `brief.integration` del CLI; verde 9/9; plantilla 928 tests
  (927 pass, 1 skip, 0 fail, 654 s); CLI 788 pass, 2 skip; lint y `astro check` limpios. Sin `alt` el error sigue
  nombrando `brief.image.alt` (test previo); sin procedencia nombra `brief.image.confirmedBy` / `brief.image.source` ·
  revisión nativa: `medium`, declinada

## Fase 3 · US1 (P1): datos nuevos confirmados

- [x] T003 [US1] Equipo, precios y testimonios (texto) (U3, zona crítica): `team`, `prices` y `testimonials` en
  `BRIEF_KEYS` y en `Site`, con las formas de `data-model.md` ("name 80", "role 80", "bio opcional 400",
  "concept 80", "price 40 · texto tal cual", "detail opcional 200", "text 400", "author `{ given, family? }` given 40 ·
  family 40", "context opcional 80"); sin confirmar no se publica; sin `source`, clave de más o atributo faltante falla
  nombrando la ruta, un caso por campo; el sitio recibe el autor como `"<given> <inicial>."` y nunca el apellido
  completo ("Marta García López" → "Marta G."; sin `family`, solo `given`); un `source` de testimonio que nombra
  Google, Maps u otra plataforma de reseñas falla; un fixture inventado con un ítem confirmado y uno sin confirmar de
  cada campo y una variante de prueba que los muestra, que entra solo a la copia temporal; escape de `<script>`, `&` y
  comillas; nada en el JSON-LD — `templates/site/src/lib/site.ts`, `templates/site/test/fixtures/sites/people.mjs`,
  `templates/site/test/fixtures/sections/about/ConTodo.astro`, `templates/site/test/brief-lists.test.mjs` · cierra:
  AC-1, AC-2, AC-5, AC-10 (FR-001 a FR-003, FR-005, FR-006, FR-008, FR-010) · nivel: máximo · est: 80k · 120 min ·
  verifica: `node --test templates/site/test/brief-lists.test.mjs`
  · **hecha** en `afd935c`: rojo 36/40 (los 4 restantes no corren: el build cae antes); verde 40/40; plantilla 978
  tests (977 pass, 1 skip, 0 fail, 678 s); CLI 788 pass, 2 skip; lint y `astro check` limpios · revisión nativa:
  `medium`, `under_budget` (queda en el tramo)
- [x] T004 [US1] Fotos de equipo y galería (U4, zona crítica): `gallery` en `BRIEF_KEYS` y en `Site` ("alt 160",
  "caption opcional 160") y `team[].photo` (`{ file, alt }`); `logoPath` generalizado a `assetPath` con carpeta y
  formatos por parámetro: "PNG, JPEG o WebP directamente en `src/assets/photos/`", sin `..`, `.`, rutas absolutas ni
  `\`, symlink que resuelve dentro del repo y de esa carpeta; `src/lib/photos.ts` con `sharp` ("integrante a 480 px de
  ancho y galería a 1600 px como máximo, sin agrandar"), AVIF y WebP, nombre `photo.<hash>.<ext>`, sin EXIF; ruta
  `src/pages/photos/[file].ts` que publica solo las confirmadas; un mismo archivo repetido se publica una vez por
  tamaño; las imágenes del fixture se generan en la copia temporal (con EXIF y GPS inventados, para probar que se
  quitan) — `templates/site/src/lib/site.ts`, `templates/site/src/lib/photos.ts`,
  `templates/site/src/pages/photos/[file].ts`, `templates/site/test/fixtures/sites/people.mjs`,
  `templates/site/test/brief-photos.test.mjs` · cierra: AC-3, AC-4 (FR-004) · nivel: máximo · est: 80k · 120 min ·
  verifica: `node --test templates/site/test/brief-photos.test.mjs`
  · **hecha** en `8ad2a7f`: rojo 20/28 contra el `site.ts` anterior (3 pasan: prueban `sharp` directo); verde 27/28
  (1 skip: symlink de archivo sin permisos en Windows); plantilla 1006 tests (1004 pass, 2 skip, 0 fail, 684 s); CLI
  788 pass, 2 skip; lint y `astro check` limpios · revisión nativa: `high` (ítem 2 escalado), consentimiento
  `medium`, declinada

## Fase 4 · US2 (P1): nada cambia para un brief de hoy

- [x] T005 [US2] Diferencial y docs (U5): `dist/` de los 3 ejemplos de `main` (`git worktree` en `mktemp -d`, fuera
  del repo, no queda como test) contra el de la rama, HTML y JSON-LD idénticos; `templates/site/AGENTS.md` (campos
  nuevos, fotos en `src/assets/photos/`, topes, `image` con procedencia, `exampleNotice` fuera de XI, fotos publicadas
  sin sección hasta US-24), `src/sections/README.md` (datos disponibles para US-24), `packages/cli/AGENTS.md` —
  `templates/site/AGENTS.md`, `templates/site/src/sections/README.md`, `packages/cli/AGENTS.md` · cierra: AC-6 (FR-003)
  · nivel: estándar · est: 30k · 45 min · verifica: `diff -r` de los dos `dist/` sin diferencias
  · **hecha**: `main` en un `git worktree` bajo `mktemp -d` (node_modules enlazado, mismo lockfile), los 3 ejemplos
  construidos en las dos ramas: `diff -rq` sin diferencias, 25 archivos cada uno (HTML y JSON-LD incluidos); worktree
  y temporal borrados. Docs: `templates/site/AGENTS.md`, `src/sections/README.md`, `packages/cli/AGENTS.md`

## Fase 5 · Cierre

- [x] T006 Revisión `security` sobre la rama: esquema del brief, topes, procedencia de `image`, rutas y proceso de
  fotos (traversal, symlinks, EXIF, nombre publicado), autor recortado, escape, texto del cliente como dato (OWASP
  LLM01) · cierra: zona crítica · nivel: máximo · est: 40k · 45 min · verifica: `Veredicto: aprobado`
  · **hecha** (`security`, opus): `Veredicto: aprobado`, 0 Altos/Medios, 5 Bajos (topes inflables con marcas
  combinantes, guarda de plataformas ampliable, apellido cargado en `given`, sin `limitInputPixels` en sharp, tests de
  privacidad sin XMP ni nombre en el contenido de `dist/`) y 4 informativos de base. Sin probes: el guard del rol
  bloquea `node` y `mktemp`
  · Bajos 1, 4 y 5 corregidos (developer, 2026-12-08: "vamos así"): tope de 10 code points por carácter
  (`MAX_CHARACTER_CODE_POINTS`), foto de más de 120 MP rechazada desde la cabecera (`MAX_PHOTO_MEGAPIXELS`,
  `limitInputPixels`), tests de XMP, ICC y nombres de archivo en el contenido de `dist/`; rojo 2/67, verde 66/67
  (1 skip); plantilla 1008 tests (1006 pass, 2 skip, 0 fail, 707 s); CLI 788 pass. Bajos 2 y 3 → #113, #114 (US-25)
- [x] T007 Verificación `qa` contra AC-1 a AC-10 y gates: lint, build, la suite entera una vez (`npm test`, ~8-9 min)
  y el guion de `quickstart.md` · cierra: AC-1 a AC-10 · nivel: estándar · est: 25k · 45 min · verifica: `npm test` y
  `npm run build`
  · **hecha** (`qa`, sonnet): `npm test` exit 0 (tools 83 pass; CLI 788 pass, 2 skip; plantilla 1006, 1004 pass, 2
  skip, 0 fail, 963 s), build, lint y `astro check` limpios; AC-1 a AC-10 con test con sujeto. Paso 4 del quickstart
  corrido por el lead en `mktemp -d`: falla con `relevamiento: "brief.image.confirmedBy" is required…`, exit 1

**AC sin tarea:** ninguno (AC-1 a AC-10 cubiertos). **`[P]`:** ninguna; T001 a T004 comparten `site.ts`.
**Fuera de alcance (spec §4):** variantes de US-24, `hasSection`/`navLinks` (#112), que el CLI pregunte estos campos
(US-25), monedas, reseñas de plataformas y un control de `verify` sobre largos.

**Cierre (2026-12-09):** PR #115 mergeado (`086be13`), con el mismo árbol que `7f250d5`. `npm test` sobre `main`:
herramientas 83/83, CLI 788/790 (2 saltados), plantilla 1006/1008 (2 saltados), 0 fallos, 709 s. #102 cerrado y en
"Lista"; #72 y #75 cerrados (los resuelve esta historia); épica #22 tildada. La revisión de Gentle AI sobre la rama
aprobó sin bloqueantes; sus dos advertencias quedaron en #116 (tope de megapíxeles) y en un comentario de #113
(falso positivo con "formulario de Google"). Destraba US-24 (#104): US-20 (#100) y US-22 (#102) están cerradas.
