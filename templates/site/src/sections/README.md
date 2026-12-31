# Section variants

`<type>/<Variant>.astro`: one folder per type of `SECTION_TYPES` (`src/lib/sections.ts`), found by its path, with no
registry (US-20, ADR-0040 point 3). A page is its composition: `composition.json` at the root of the site repo
(`{ "$schemaVersion": 1, "sections": [{ key, reason, custom? }] }`, written by `specmate compose`; US-25), or the file named by
`SITE_COMPOSITION` (tests and variants, which may be a bare list of keys); without either it is `DEFAULT_COMPOSITION`,
the `Clasica` variant of each type (US-23, US-24). `drawing`, optional, names the drawing of the trade
(`src/assets/drawings/<drawing>.svg`, US-27), shown when the client confirmed no cover photo; without its file the build
fails naming it.

## The contract of a variant

- **Props:** only `site` (`Site` from `src/lib/site.ts`). Nothing else is read.
- **Ids belong to the type** (`SECTION_IDS`): the section is `id={SECTION_IDS.<type>}` and its heading
  `id={`titulo-${id}`}`; the hero's h1 is `id={SECTION_IDS.hero}` (`titulo`, the only h1 of the page). Services render
  each free section of the brief with its own `id`. The header links to these ids, so a variant never invents its own.
  A composition has one variant per type.
- **Only confirmed data** (US-23 S3): render nothing, not even an empty section or heading, when
  `hasSection(<type>, site)` is false. The address and "Cómo llegar" only with `site.address` (`directionsUrl`), the
  service area with `site.areaServed` (ADR-0035). Contact hrefs only from `contactLinks` (`src/lib/contact.ts`).
- **Data per type:** hero `name`, `tagline`, `differentiator` and the main button (`mainAction`, `src/lib/action.ts`), `exampleNotice`, and the photo `image` (`{file, alt}`), shown through
  `coverImage` only when there is one: the variant must look right without it; about `about`; services `sections` (`{id, title, body}` or `{id, title, items}`); hours `hours`
  with `hoursText`; location `address` (`addressText`), `directionsUrl`, `areaServed`; contact `contactLinks`,
  `profiles`; faq `faq` (`{question, answer}`); team `team` (`{name, role, bio?, photo?: {file, alt}}`); gallery
  `gallery` (`{file, alt, caption?}`); prices `prices` (`{concept, price, detail?}`, the price as written);
  testimonials `testimonials` (`{text, author, context?}`, the author already published as "Marta G."; never the full
  surname). Only confirmed items, possibly none; none of the last four goes to the JSON-LD.
- **Photos** (US-24): a team or gallery photo is shown through `photoImage(photo, 'team' | 'gallery', __SITE_ROOT__)`
  of `src/lib/photos.ts`, which gives the `<source>`s (AVIF and WebP under `/photos/`, each at most 250 KB), the
  fallback `src`, `alt`, `width` and `height`; the variant writes its own `<picture>` so its scoped styles reach the
  image. Never from the photo's `file` path. A member without a confirmed photo shows without one.
- **Styles:** a scoped `<style>` with tokens only (`/tokens.css`): no loose colors or sizes, no `style=`, `is:global`,
  `:global(`, imported stylesheets or `<link>` (`test/lib/section-rules.mjs`). Global helpers of `global.css` such as
  `.container` may be used. Every `main > section` already rises into view (`global.css`); any other motion goes inside
  `@media (prefers-reduced-motion: no-preference)` (rule `motion`), with a still, complete version outside it. No
  horizontal scroll container (rule `horizontal scroll`): a strip that moves sideways is driven by the page scroll. The
  scroll effects to reach for (pin and scrub, stacked cards, scale reveal, text highlight, image sequence) and how to
  build them in CSS are in the `scroll-motion` skill.
- **Verify alone:** `npm run verify:section -- <type>/<Variant>` (rules, then `a11y`, `behavior`, `html` and `weight`
  ≤ 30 KB on the invented brief `test/fixtures/sites/section.mjs`, which confirms data for every type; its photos are drawn
  into the copy by `writeFixturePhotos`).

## An a-medida section (US-25 FR-008, FR-009; ADR-0032 point 5)

What the library does not have is written for one site, lives in its repo and is quoted apart.

- **Where:** `src/sections/a-medida/<Nombre>.astro` of the site, `<Nombre>` a component name. The template's library
  never holds one; the test ones are in `test/fixtures/sections/a-medida/` (`Carta`, invented).
- **Marked in the composition:** `{ "key": "a-medida/<Nombre>", "reason": "…", "custom": true }` in `composition.json`.
  In the list form of `SITE_COMPOSITION` (tests) it is the same object without `reason`: `{ "key": "a-medida/<Nombre>",
  "custom": true }`; a bare `"a-medida/<Nombre>"` is unmarked. Without the mark, or with `custom` on a library type, the
  build fails naming it. Several a-medida sections may share a page, one per name.
- **Content:** only `site.custom.<Nombre>` (`brief.custom`, confirmed): `{ title, text }` or `{ title, items }`; render
  both forms, and nothing when it is missing. A key of `brief.custom` that names no a-medida section of the composition
  breaks the build (`checkCustomContent`, run by `Base.astro`).
- **Rules** (the build runs them and fails naming file and line): the same as a variant, plus `literal text`: a text written in the section fails, with file and line, wherever
  it is: the markup, `{'texto'}`, a constant, an attribute people see or hear (`alt`, `title`, `aria-label`…), a prop of
  a component, or the CSS (`content`, a list marker, a custom property). So does a number shown as is (`{35}`) or held in
  a list or an object. When in doubt it fails: write a class name in its `class`, not in a constant. It does not see what
  a `<script>` writes, nor the text inside an imported `.ts` module or component. Its `id` is its own, never
  one of `SECTION_IDS`, and it has no header link.
- **Verify alone:** `npm run verify:section -- a-medida/<Nombre> --from <carpeta>`, on the invented brief plus the
  invented content `CUSTOM_CONTENT` (`test/fixtures/sites/a-medida.mjs`, the list form) as `brief.custom.<Nombre>`. One
  that renders nothing on it cannot be measured, and fails.
