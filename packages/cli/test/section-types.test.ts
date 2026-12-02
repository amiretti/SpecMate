// Rule (US-20 plan decision 3): the section types of the relevamiento and the folders of the template's section library
// are one vocabulary. The template's list lives in templates/site/src/lib/sections.ts and travels to each client repo,
// which has no CLI, so the check lives here, where both exist.
import { describe, expect, it } from 'vitest';
import { SECTION_TYPES as TEMPLATE_TYPES } from '../../../templates/site/src/lib/sections.ts';
import { SECTION_TYPES } from '../src/domain/sections.ts';

describe('section types', () => {
  it('the template library uses the same types as the relevamiento, in the same order', () => {
    expect([...TEMPLATE_TYPES]).toEqual([...SECTION_TYPES]);
  });
});
