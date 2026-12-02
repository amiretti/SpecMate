# Plan de implementación: US-20, base de la biblioteca de secciones

**Rama**: `100-biblioteca-secciones-base` | **Fecha**: 2026-12-01 | **Spec**: [spec.md](./spec.md) (aprobada 2026-12-01, D1 = solo variantes de prueba) | **Plan**: aprobado (2026-12-02, developer: "sí, perfecto", con el desvío de la decisión 6)
**Artefactos**: este plan · [data-model.md](./data-model.md) (contrato de tokens ampliado y composición) ·
[quickstart.md](./quickstart.md) (zona crítica). Sin `research.md`: las alternativas se resuelven abajo, con lo que ya
usa la plantilla. Sin `contracts/`: la interfaz es la composición y el contrato de tokens, en `data-model.md`.

## Resumen

Las variantes viven en `templates/site/src/sections/<tipo>/<Variante>.astro` y un módulo las descubre con
`import.meta.glob` (ya usado en `sitemap.xml.ts:6`). Una composición (lista de `<tipo>/<Variante>`) entra al build como
entra hoy el brief, por variable de entorno; una variante inexistente corta el build nombrándola. El contrato de tokens
suma tres parejas de color, la familia de títulos y el tamaño de portada. Un control de la biblioteca revisa nombres,
literales en `<style>` y alcance de estilos. Un script verifica una variante sola sobre un brief inventado con los
controles que ya existen, más uno nuevo de peso. Sin dependencias nuevas.

## Contexto técnico

`templates/site`: Astro estático, `node --test` (`test/*.test.mjs`), Biome, LF. Build de prueba con
`test/lib/build.mjs` (`buildSite({data,out})`, `SITE_DATA`/`SITE_OUT`). Controles en `scripts/controls/*.mjs`, cada uno
con `run(dir)`; `small-site.test.mjs` es el patrón para aplicarlos a un build suelto. `inlineStylesheets:'never'`: los
estilos acotados de un `.astro` salen como `_astro/*.css`, compatibles con la CSP. El CLI importa en tiempo de ejecución
`src/lib/tokens.ts` del sitio (`node-site-tokens.ts:14-28`): los tokens nuevos le llegan solos (FR-010).

## Decisiones

1. **Descubrimiento** (FR-001 a FR-003): `src/lib/sections.ts` hace `import.meta.glob('../sections/*/*.astro', {eager})`
   y expone `resolveComposition(list)`. Un `<tipo>/<Variante>` sin archivo lanza
   `section variant "services/NoExiste" does not exist in src/sections/`. `src/components/Sections.astro` pinta la lista.
2. **Composición provisoria** (supuesto 3 de la spec): `SITE_COMPOSITION` apunta a un JSON con la lista; sin la variable,
   la lista es vacía. `index.astro` suma solo `<Sections />` al final, que con lista vacía no pinta nada (D1: la página
   no cambia). E3 reemplaza la variable por el archivo de opción.
3. **Tipos**: la plantilla exporta `SECTION_TYPES` en `src/lib/sections.ts`; `consistency.test.mjs` exige que sea igual
   al del CLI (`packages/cli/src/domain/sections.ts:10`). Nombre de variante: `^[A-Z][A-Za-z0-9]*$`.
4. **Control de la biblioteca** (FR-004, FR-007, FR-008): `test/lib/section-rules.mjs` recibe una carpeta y devuelve
   hallazgos `{file, line, rule}`: carpeta de tipo desconocida, nombre inválido, literal (reusa `findLiterals` sobre cada
   `<style>`), atributo `style=`, `is:global` o `:global(`. Se aplica a `src/sections/` (debe dar cero) y a fixtures que
   deben fallar.
5. **Variantes de prueba fuera del producto** (D1): viven en `test/fixtures/sections/<tipo>/<Variante>.astro` y entran a
   un build solo en una copia temporal de la plantilla (`test/lib/template-copy.mjs`: copia `src`, config y `public`;
   `node_modules` por junction en Windows). Alternativa descartada: globear también `test/`, porque Vite podría arrastrar
   su CSS al sitio del cliente.
6. **Contrato de tokens** (FR-005, FR-006): ver `data-model.md`. `tokens.ts` declara `PAIRS` (fondo → texto) y rechaza un
   fondo sin su texto nombrando el token. El CLI suma las tres parejas nuevas a `CONTRAST_PAIRS`
   (`packages/cli/src/domain/contrast.ts:27`): sin eso, un `tokens.json` de cliente con una pareja ilegible pasaría
   `specmate tokens` y fallaría recién en `verify`. **Desvío a aprobar:** FR-010 dice que el CLI no cambia; esto cambia
   su tabla de contraste, no la lista de tokens.
7. **Verificación aislada** (FR-009): `scripts/verify-section.mjs <tipo>/<Variante> [--from <dir>]` construye la copia
   con el brief inventado `test/fixtures/sites/section.mjs` y la composición `[variante]`, y corre `a11y` (axe, incluido
   contraste), `behavior` (CSP real y 360/768/1280 px), `html` y `weight`. **`weight` es nuevo**: HTML + CSS + JS del
   build, menos el de un build con composición vacía, ≤ 30 KB (las imágenes ya las cubre `dist-assets` a 250 KB).
   Como todo control nuevo, suma su mutación a `test/lib/mutations-*.mjs` y pasa `controls-isolation`.

## Constitution Check (pasa)

I ✅ sin dependencias · IV ✅ rojo primero, un test por regla (AC-1 a AC-10) · VI ✅ cada falla nombra variante, archivo o
token · XII ✅ brief y variantes inventados. **Zona crítica (§5): sí**, plantilla y CSP; revisión `security` antes del
merge. **Contrato consumido (riesgo ítem 3):** `TOKEN_PATHS` y `CONTRAST_PAIRS`; verificador `qa` independiente.
**Bloqueos (§7):** ninguno. **RFC: no**: ADR-0040 punto 3 fija la ruta, el descubrimiento y el contrato.

## Estructura

```
templates/site/src/lib/sections.ts          tipos, descubrimiento, resolveComposition
templates/site/src/components/Sections.astro
templates/site/src/lib/tokens.ts            + parejas, familia de títulos, portada
templates/site/src/data/tokens.json         + valores inventados de ejemplo
templates/site/src/sections/                vacía (D1), con un README de una línea
templates/site/scripts/verify-section.mjs · scripts/controls/weight.mjs
templates/site/test/sections-*.test.mjs · test/lib/{section-rules,template-copy}.mjs · test/fixtures/sections/
packages/cli/src/domain/contrast.ts          + 3 parejas (decisión 6)
```

## Riesgos

- `tokens.test.mjs` fija 21/7/28 tokens: se actualiza junto con el contrato.
- Copiar la plantilla en cada test de variante es lento: un solo build por fixture, reusado entre casos.
- Estimación actualizada: **M · ~300k tok · ~10 h** (copia temporal y control de peso nuevos).
