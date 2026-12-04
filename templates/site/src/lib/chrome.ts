// The page chrome (US-21 S5, ADR-0040 point 3): header and footer are variants in their own folder,
// src/chrome/<part>/<Variant>.astro, held to the same rules as a section variant. They are not section types: those are
// the ids of the relevamiento (src/lib/sections.ts). Until the option files of E3 pick one, Base.astro renders a default.

/** The chrome parts: one folder each under src/chrome/. */
export const CHROME_PARTS = ['header', 'footer'] as const;

export type ChromePart = (typeof CHROME_PARTS)[number];
