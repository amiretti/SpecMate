# Section variants

`<type>/<Variant>.astro`: one folder per type of `SECTION_TYPES` (`src/lib/sections.ts`), found by its path, with no
registry (US-20, ADR-0040 point 3). A page is its composition; without `SITE_COMPOSITION` it is
`DEFAULT_COMPOSITION`, the `Clasica` variant of each type (US-23).

## The contract of a variant

- **Props:** only `site` (`Site` from `src/lib/site.ts`). Nothing else is read.
- **Ids belong to the type** (`SECTION_IDS`): the section is `id={SECTION_IDS.<type>}` and its heading
  `id={`titulo-${id}`}`; the hero's h1 is `id={SECTION_IDS.hero}` (`titulo`, the only h1 of the page). Services render
  each free section of the brief with its own `id`. The header links to these ids, so a variant never invents its own.
  A composition has one variant per type.
- **Only confirmed data** (US-23 S3): render nothing, not even an empty section or heading, when
  `hasSection(<type>, site)` is false. The address and "Cómo llegar" only with `site.address` (`directionsUrl`), the
  service area with `site.areaServed` (ADR-0035). Contact hrefs only from `contactLinks` (`src/lib/contact.ts`).
- **Data per type:** hero `name`, `tagline`, `exampleNotice`, the photo (`src/assets/vidriera.jpg`) with
  `site.image.alt`; about `about`; services `sections` (`{id, title, body}` or `{id, title, items}`); hours `hours`
  with `hoursText`; location `address` (`addressText`), `directionsUrl`, `areaServed`; contact `contactLinks`,
  `profiles`; faq `faq` (`{question, answer}`).
- **Data with no type yet (US-22, for US-24):** `team` (`{name, role, bio?, photo?: {file, alt}}`), `gallery`
  (`{file, alt, caption?}`), `prices` (`{concept, price, detail?}`, the price as written) and `testimonials`
  (`{text, author, context?}`, the author already published as "Marta G."; never the full surname). Only confirmed
  items, possibly none. A photo is shown through `photoVariant(file, 'team' | 'gallery', root)` of
  `src/lib/photos.ts` (AVIF and WebP under `/photos/`), never from its `file` path. None of them goes to the JSON-LD.
- **Styles:** a scoped `<style>` with tokens only (`/tokens.css`): no loose colors or sizes, no `style=`, `is:global`,
  `:global(`, imported stylesheets or `<link>` (`test/lib/section-rules.mjs`). Global helpers of `global.css` such as
  `.container` may be used. Every `main > section` already rises into view (`global.css`); any other motion goes inside
  `@media (prefers-reduced-motion: no-preference)`.
- **Verify alone:** `npm run verify:section -- <type>/<Variant>` (rules, then `a11y`, `behavior`, `html` and `weight`
  ≤ 30 KB on the invented brief `test/fixtures/sites/section.mjs`, which confirms data for every type).
