Header and footer variants: `<part>/<Variant>.astro`, one folder per part of `src/lib/chrome.ts` (US-21, ADR-0040 point 3). Same rules as a section variant: tokens only, styles scoped to the variant.
- **The menu of a phone** (Harvi, 2026-12-31, every site): the icon with three bars, which turns into a cross when it is open;
  never the word. "Menú" stays as its name for a screen reader, and the icon is at least 44 px (`test/interactions.test.mjs`).
