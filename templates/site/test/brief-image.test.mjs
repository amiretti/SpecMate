// Rules (US-22 FR-009, AC-9, D1, D2; #72): the alt of the hero image is published, so it is a datum like any other
// (principle XI): it carries where it came from (`source`) and who confirmed it (`confirmedBy`), and without either the
// build fails naming the path, as for the name or the tagline. Confirmed, the site gets the same alt as before and
// nothing of its provenance. `exampleNotice` stays a text of the template, outside XI (D2): it is the notice that the
// business is invented, written by Harvi, not by the client, so it takes a plain string with no provenance.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseRelevamiento } from '../src/lib/site.ts';
import { readExample, root } from './lib/build.mjs';

const parse = (input) => parseRelevamiento(input, { root });
const REQUIRED = 'is required: the client must confirm this datum (who confirmed it, how and when)';

function withImage(change) {
  const d = readExample('address');
  change(d.brief.image);
  return d;
}

function failsWith(input, message) {
  assert.throws(
    () => parse(input),
    (error) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, message);
      return true;
    },
  );
}

describe('the alt of the hero image is a confirmed datum (AC-9, D1)', () => {
  it('without confirmedBy the build fails naming brief.image', () => {
    failsWith(
      withImage((image) => delete image.confirmedBy),
      `relevamiento: "brief.image.confirmedBy" ${REQUIRED}`,
    );
  });

  it('with an empty confirmedBy it fails the same way', () => {
    failsWith(
      withImage((image) => (image.confirmedBy = '  ')),
      `relevamiento: "brief.image.confirmedBy" ${REQUIRED}`,
    );
  });

  it('without source the build fails naming brief.image.source', () => {
    failsWith(
      withImage((image) => delete image.source),
      'relevamiento: "brief.image.source" must be a non-empty string',
    );
  });

  it('a brief that carries only the alt, as before this story, fails', () => {
    const d = readExample('address');
    d.brief.image = { alt: d.brief.image.alt };
    failsWith(d, 'relevamiento: "brief.image.source" must be a non-empty string');
  });

  it('an unknown key in brief.image still fails', () => {
    failsWith(
      withImage((image) => (image.src = 'vidriera.jpg')),
      'relevamiento: "brief.image.src" is not a known field (typo?)',
    );
  });

  it('confirmed, the site gets the same alt as before and none of its provenance', () => {
    const d = readExample('address');
    const site = parse(d);
    assert.deepEqual(site.image, { alt: d.brief.image.alt });
  });

  it('every example and fixture brief carries the provenance of its alt', () => {
    for (const name of ['address', 'area', 'online']) {
      const { image } = readExample(name).brief;
      assert.ok(image.source && image.confirmedBy, `${name}: image without provenance`);
    }
  });
});

describe('exampleNotice is a text of the template, outside principle XI (D2)', () => {
  it('a plain string with no provenance is published as is', () => {
    const d = readExample('address');
    d.brief.exampleNotice = 'Sitio de ejemplo: el negocio es inventado.';
    assert.equal(parse(d).exampleNotice, 'Sitio de ejemplo: el negocio es inventado.');
  });

  it('it is optional: without it the site has no notice', () => {
    const d = readExample('address');
    delete d.brief.exampleNotice;
    assert.equal(parse(d).exampleNotice, undefined);
  });
});
