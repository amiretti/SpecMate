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
  with `hoursText`; location `address` (`addressText`), `directionsUrl`, `areaServed`, `map` (below); contact `contactLinks`,
  `profiles`; faq `faq` (`{question, answer}`); team `team` (`{name, role, bio?, photo?: {file, alt}}`); gallery
  `gallery` (`{file, alt, caption?}`); prices `prices` (`{concept, price, detail?}`, the price as written);
  testimonials `testimonials` (`{text, author, context?}`, the author already published as "Marta G."; never the full
  surname). Only confirmed items, possibly none; none of the last four goes to the JSON-LD.
- **Rhythm** (US-27, `src/lib/rhythm.ts`): every variant has a row in `RHYTHM`, `{ layout, scale, ground? }`, and a
  test requires it. `Sections.astro` puts each section in a container with `data-ground` (`base`, `tint` or `inverse`),
  computed so that no two in a row look the same, and `data-scale`; the cover is the only `display`. `global.css`
  repaints `--color-text`, `--color-text-muted`, `--color-surface`, `--color-accent`, `--color-on-accent` and
  `--color-focus` with the pair of the ground, and gives the title size and the space of the scale: a variant uses those
  and never `--color-bg`, so it is readable on any ground. One that paints its own band or tinted cards declares a fixed
  `ground`.
- **The map** (ADR-0043): with `site.map` (`{file, sha256}`, only confirmed and with the address and the coordinates confirmed)
  Ubicación has the map of the place behind it, and without it the section is the same as ever. A variant renders
  `components/PlaceMap.astro` (streets, pin and the "© OpenStreetMap" attribution, which is never left out) at the end of
  its section and passes `cover` to `Directions`, so the whole map does what "Cómo llegar" does. The section is
  `position: relative; isolation: isolate`, says where things go with `--map-inset`, `--pin-x`, `--pin-y` and
  `--osm-rise`, positions no ancestor of `Directions`, and keeps the card off the pin and the attribution; the texts of the
  card go over that link (`z-index: 2`). With a map the rhythm is always `feature` on the `base` ground, so here
  `--color-bg` may be used. The section has `class="on-map"`, which keeps its space above the card after another `base` section (`global.css`), and `map-to-edge` when the section ends in the map. The file is data:
  `src/lib/map.ts` reads it against its whole grammar (at most 40 KB) and compares its sha256 with the confirmed one, and the build refuses the rest.
- **The cover** (US-27): the differentiator through `ownDifferentiator` (`src/lib/hero.ts`; none when it repeats the
  tagline), the button through `components/MainButton.astro`, and without a confirmed photo the drawing of the trade
  (`virtual:specmate/drawing`, undefined without one), or else the initial of the name, in every cover (`components/CoverArt.astro`; `Banda` sets its own). A drawing is an SVG of `src/assets/drawings/`, at most 8 KB, made of
  shapes colored with `var(--color-…)`; `src/lib/drawings.ts` lists what it may hold and the build refuses the rest. It is
  decorative and never stands for the place, the team or a job of the client. With a photo, `Clasica` is the photo from edge to
  edge, with the words on a block of the page cut into its corner; `class="nears"` brings a photo closer with the scroll. Its `class="turns"` part turns with the
  scroll and its `class="still"` part stays put.
- **Little and much** (US-27 FR-008): one thing leads each section, and one datum fills it. A variant picks its size from
  the length or the number of the confirmed data (a short `about` is a statement, a long one is set in columns; one price
  leads and the others go beside it or below), never with added copy. A confirmed text is never rewritten: a "desde" may
  be smaller than its number, but the element still reads exactly as the brief. The initials that stand for a missing
  portrait are decorative (`data-initials`, `aria-hidden`). A line between items is `1px solid var(--color-rule)`.
- **Photos** (US-24): a team or gallery photo is shown through `photoImage(photo, 'team' | 'gallery', __SITE_ROOT__)`
  of `src/lib/photos.ts`, which gives the `<source>`s (AVIF and WebP under `/photos/`, each at most 250 KB), the
  fallback `src`, `alt`, `width` and `height`; the variant writes its own `<picture>` so its scoped styles reach the
  image. Never from the photo's `file` path. A member without a confirmed photo shows without one.
- **Styles:** a scoped `<style>` with tokens only (`/tokens.css`): no loose colors or sizes, no `style=`, `is:global`,
  `:global(`, imported stylesheets or `<link>` (`test/lib/section-rules.mjs`). Global helpers of `global.css` such as
  `.container` may be used. Any motion goes inside
  `@media (prefers-reduced-motion: no-preference)` (rule `motion`), with a still, complete version outside it. A variant
  that ties an animation to the scroll goes in `SCENES` of `src/lib/rhythm.ts` (US-27 FR-007): no two sections in a row
  move, so the cover gives way to it and two of them together fail the build, naming both. No
  horizontal scroll container (rule `horizontal scroll`), except a carousel that stops at each item (`scroll-snap-type: x
  mandatory` in the same rule), which takes the focus and keeps a bar where the browser has no scroll buttons. The
  scroll effects to reach for (pin and scrub, stacked cards, scale reveal, text highlight, image sequence) and how to
  build them in CSS are in the `scroll-motion` skill.
- **Scenes** (US-27 FR-007): a variant that moves is a resource, never an obligation, and says in its header from how much
  content it shines; with less, with reduced motion or without support it is still and whole. `team/Escena` (2 to 6 people,
  each with a photo) holds the section while the scroll changes the person; the CLI proposes it when it applies.
  `team/Letras` is the same scene when somebody's photo is missing: the initial is the portrait, over a color each.
  `testimonials/Apilados` (2 to 6, none long) piles one panel over the other;
  `services/Iluminada` lights each service as it is read; `gallery/Escena` (3 photos or more) opens the first one to the page; `testimonials/Carrusel` takes any number and
  scrolls on its own, so it may go next to a scene.
- **No gaps** (US-27 FR-008; `test/library-fill.test.mjs`): items laid out in rows share every row, whatever their number
  (`flex: 1 1` over a least width), so none is left alone in a row made for several.
- **Keyframes** are not scoped by Astro: they start with the name of the variant (`team-escena-open`; rule `keyframes
  name`), or a section would move with those of another one of the page.
- **Links** (Harvi, 2026-12-31, every site): never underlined, at rest or on hover (rule `underline`). A link answers the
  pointer with an effect of `global.css`: `data-effect="magnify"` on a short row of links (the one under the pointer
  grows, its neighbours less) and `data-effect="focus"` on a list of links (the others go out of focus). Between pages the
  site crossfades, and what two pages share travels between them (`view-transition-name`). "Cómo llegar" is always
  `src/components/Directions.astro`: a new tab, and the choice of app on a phone. A link inside a paragraph has to be told
  apart without its color alone (WCAG 1.4.1): weight, or a button.
- **Text still to be read** (US-27): `--color-text-dim`, the text color of any ground as dim as AA allows (`tokens.ts`).
- **A brand color as text** (US-27): `--color-accent-ink` and `--color-secondary-ink`, never `--color-accent` or
  `--color-secondary`, which are only checked as a background with their pair. The build gives the brand color where it
  reads at 4.5:1 on the page, and the text color otherwise.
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
