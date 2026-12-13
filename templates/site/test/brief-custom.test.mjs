// Rules (US-25 FR-007, FR-008, data-model.md; T002): the brief takes `custom`, the content of the a-medida sections, as
// { [Nombre]: { title, text | items, source, confirmedBy } } with the limits of a free section (TEXT_LIMITS). Its form
// is checked always (a missing source, an unknown key, a missing title or text, a limit passed fails naming the path,
// one case per field), and only a confirmed entry reaches the site. The other lists of the brief keep their form.
// That a key names an a-medida section of the composition is checked by the build (T008).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseRelevamiento } from '../src/lib/site.ts';
import people from './fixtures/sites/people.mjs';
import { root } from './lib/build.mjs';

const parse = (input) => parseRelevamiento(input, { root });
const BY = 'Harvi, por WhatsApp, 2026-12-13';
const withCustom = (custom) => {
  const d = structuredClone(people);
  d.brief.custom = custom;
  return d;
};
const failsWith = (custom, message) => assert.throws(() => parse(withCustom(custom)), { message });

const carta = { title: 'Vinos por copa', items: ['Malbec', 'Torrontés'], source: 'carta.md', confirmedBy: BY };
const historia = {
  title: 'Nuestra historia',
  text: 'Desde 1998 <b>&</b> "familia".',
  source: 'info.txt',
  confirmedBy: BY,
};

describe('brief.custom: only confirmed entries reach the site', () => {
  it('a confirmed entry is published with its title and text or items, without provenance', () => {
    const site = parse(withCustom({ Carta: carta, Historia: historia }));
    assert.deepEqual(site.custom, {
      Carta: { title: 'Vinos por copa', items: ['Malbec', 'Torrontés'] },
      Historia: { title: 'Nuestra historia', text: 'Desde 1998 <b>&</b> "familia".' },
    });
  });

  it('an entry without confirmedBy is not published', () => {
    const { confirmedBy: _, ...unconfirmed } = carta;
    assert.deepEqual(parse(withCustom({ Carta: unconfirmed, Historia: historia })).custom, {
      Historia: { title: 'Nuestra historia', text: 'Desde 1998 <b>&</b> "familia".' },
    });
    assert.deepEqual(parse(withCustom({ Carta: { ...carta, confirmedBy: '  ' } })).custom, {});
  });

  it('without custom the site has none', () => {
    assert.deepEqual(parse(structuredClone(people)).custom, {});
  });

  it('the other lists keep their form', () => {
    const before = parse(structuredClone(people));
    const after = parse(withCustom({ Carta: carta }));
    for (const key of ['sections', 'team', 'gallery', 'prices', 'testimonials'])
      assert.deepEqual(after[key], before[key], key);
  });
});

describe('brief.custom: the form is checked always, naming the path', () => {
  it('custom must be an object', () => {
    failsWith([carta], 'relevamiento: "brief.custom" must be an object');
  });

  it('the name is the component name of the a-medida section', () => {
    failsWith(
      { carta },
      'relevamiento: "brief.custom.carta" must be a component name: a capital, then letters or digits',
    );
    failsWith(
      { 'Mi-Carta': carta },
      'relevamiento: "brief.custom.Mi-Carta" must be a component name: a capital, then letters or digits',
    );
  });

  it('an entry must be an object', () => {
    failsWith({ Carta: 'Malbec' }, 'relevamiento: "brief.custom.Carta" must be an object');
  });

  it('a key of more fails naming it', () => {
    failsWith(
      { Carta: { ...carta, color: 'red' } },
      'relevamiento: "brief.custom.Carta.color" is not a known field (typo?)',
    );
  });

  it('source is required, confirmed or not', () => {
    const { source: _, ...noSource } = carta;
    assert.throws(
      () => parse(withCustom({ Carta: noSource })),
      (e) => e.message.startsWith('relevamiento: "brief.custom.Carta.source"'),
    );
    const { confirmedBy: __, ...draft } = noSource;
    assert.throws(
      () => parse(withCustom({ Carta: draft })),
      (e) => e.message.startsWith('relevamiento: "brief.custom.Carta.source"'),
    );
  });

  it('confirmedBy must be text', () => {
    failsWith(
      { Carta: { ...carta, confirmedBy: 7 } },
      'relevamiento: "brief.custom.Carta.confirmedBy" must be text: who confirmed it, how and when',
    );
  });

  it('title is required', () => {
    const { title: _, ...noTitle } = carta;
    assert.throws(
      () => parse(withCustom({ Carta: noTitle })),
      (e) => e.message.startsWith('relevamiento: "brief.custom.Carta.title"'),
    );
  });

  it('either text or items, not both nor none', () => {
    failsWith(
      { Carta: { ...carta, text: 'x' } },
      'relevamiento: "brief.custom.Carta" needs either text (a text) or items (a list), not both',
    );
    const { items: _, ...none } = carta;
    failsWith(
      { Carta: none },
      'relevamiento: "brief.custom.Carta" needs either text (a text) or items (a list), not both',
    );
  });

  it('items must be a non-empty list of texts', () => {
    failsWith(
      { Carta: { ...carta, items: [] } },
      'relevamiento: "brief.custom.Carta.items" must list at least one item',
    );
    failsWith({ Carta: { ...carta, items: 'Malbec' } }, 'relevamiento: "brief.custom.Carta.items" must be an array');
    assert.throws(
      () => parse(withCustom({ Carta: { ...carta, items: ['Malbec', 3] } })),
      (e) => e.message.startsWith('relevamiento: "brief.custom.Carta.items[1]"'),
    );
  });

  it('the limits of a free section, confirmed or not', () => {
    failsWith(
      { Carta: { ...carta, title: 'a'.repeat(81) } },
      'relevamiento: "brief.custom.Carta.title" has 81 characters (max 80)',
    );
    failsWith(
      { Historia: { ...historia, text: 'a'.repeat(1001) } },
      'relevamiento: "brief.custom.Historia.text" has 1001 characters (max 1000)',
    );
    failsWith(
      { Carta: { ...carta, items: ['a'.repeat(121)] } },
      'relevamiento: "brief.custom.Carta.items[0]" has 121 characters (max 120)',
    );
    const { confirmedBy: _, ...draft } = carta;
    failsWith(
      { Carta: { ...draft, title: 'a'.repeat(81) } },
      'relevamiento: "brief.custom.Carta.title" has 81 characters (max 80)',
    );
  });

  it('at the limits it is published', () => {
    const site = parse(
      withCustom({
        Carta: { ...carta, title: 'a'.repeat(80), items: ['b'.repeat(120)] },
        Historia: { ...historia, text: 'c'.repeat(1000) },
      }),
    );
    assert.equal(site.custom.Carta.title.length, 80);
    assert.equal(site.custom.Historia.text.length, 1000);
  });
});
