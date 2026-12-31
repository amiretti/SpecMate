// What the three covers share (US-27 FR-001).
import type { Site } from './site.ts';

/** A text as it reads: no difference of case, spaces or final stop. */
const read = (text: string): string => text.trim().replace(/\s+/g, ' ').replace(/\.$/, '').toLocaleLowerCase('es');

/** The confirmed differentiator, unless it says the same as the tagline: a cover never says one thing twice. */
export const ownDifferentiator = ({
  differentiator,
  tagline,
}: Pick<Site, 'differentiator' | 'tagline'>): string | undefined =>
  differentiator !== undefined && read(differentiator) !== read(tagline) ? differentiator : undefined;

/** From these lengths on, the name and the differentiator of the cover are set smaller. */
export const LONG_NAME = 20;
export const LONG_DIFFERENTIATOR = 110;
