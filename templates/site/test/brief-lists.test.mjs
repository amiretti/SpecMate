// Rules (US-22 FR-001 to FR-003, FR-005, FR-006, FR-008, FR-010; AC-1, AC-2, AC-5, AC-10): the brief takes a team,
// prices and testimonials, each an optional list with the pattern of the FAQ: the form of every item is checked always
// (a missing source, an unknown key or a missing attribute fails naming the path), and only a confirmed item reaches
// the site. A testimonial's author is kept whole in the brief and published as first name and initial ("Marta G."),
// so no section can show the full surname. A testimonial whose source names Google, Maps or another review platform
// fails: testimonials come from the client. Nothing of these lists reaches the JSON-LD (plan decision 6).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { parseRelevamiento } from '../src/lib/site.ts';
import people, { HIDDEN } from './fixtures/sites/people.mjs';
import { buildSite, fixtureData, root } from './lib/build.mjs';
import { listFiles } from './lib/scan.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const parse = (input) => parseRelevamiento(input, { root });
const copyOf = () => structuredClone(people);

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

/** A copy of the fixture with item 0 of list `key` changed by `change`. */
function withItem(key, change) {
  const d = copyOf();
  change(d.brief[key][0]);
  return d;
}

describe('only confirmed items reach the site (AC-1, AC-2)', () => {
  it('team, prices and testimonials hold the confirmed items, in order, without provenance', () => {
    const site = parse(people);
    assert.deepEqual(site.team, [
      {
        name: 'Lucía Ferreyra',
        role: 'Carpintera',
        bio: 'Diez años en muebles a medida <script>alert(1)</script> & "detalles".',
      },
      { name: 'Tomás Ferreyra', role: 'Lustrador' },
    ]);
    assert.deepEqual(site.prices, [
      { concept: 'Mesa de 6 personas', price: 'Desde $ 450.000', detail: 'Roble o paraíso & lustre "mate"' },
      { concept: 'Silla <b>de roble</b>', price: 'A consultar' },
    ]);
    assert.deepEqual(site.testimonials, [
      {
        text: 'Quedó perfecta, <i>justo</i> lo que queríamos & más.',
        author: 'Marta G.',
        context: 'Cliente desde 2020',
      },
      { text: 'Muy prolijos con los tiempos.', author: 'Ana María' },
    ]);
  });

  it('without the lists, or with empty ones, the site gets empty lists', () => {
    const d = copyOf();
    delete d.brief.team;
    d.brief.prices = [];
    delete d.brief.testimonials;
    const site = parse(d);
    assert.deepEqual([site.team, site.prices, site.testimonials], [[], [], []]);
  });

  it('a price is published as written: no currency nor number format is applied', () => {
    const d = withItem('prices', (p) => (p.price = 'USD 1.200,50 + IVA'));
    assert.equal(parse(d).prices[0].price, 'USD 1.200,50 + IVA');
  });
});

describe('the form of every item is checked, confirmed or not (AC-5, FR-010)', () => {
  const LISTS = {
    team: { required: ['name', 'role'], optional: ['bio'] },
    prices: { required: ['concept', 'price'], optional: ['detail'] },
    testimonials: { required: ['text'], optional: ['context'] },
  };

  for (const [key, { required, optional }] of Object.entries(LISTS)) {
    it(`brief.${key} must be an array`, () => {
      const d = copyOf();
      d.brief[key] = { name: 'x' };
      failsWith(d, `relevamiento: "brief.${key}" must be an array`);
    });

    it(`brief.${key}[0] without source fails naming it`, () => {
      failsWith(
        withItem(key, (item) => delete item.source),
        `relevamiento: "brief.${key}[0].source" must be a non-empty string`,
      );
    });

    it(`brief.${key}[0] with an unknown key fails naming it`, () => {
      failsWith(
        withItem(key, (item) => (item.extra = 'x')),
        `relevamiento: "brief.${key}[0].extra" is not a known field (typo?)`,
      );
    });

    for (const attribute of required) {
      it(`brief.${key}[0].${attribute} is required`, () => {
        failsWith(
          withItem(key, (item) => delete item[attribute]),
          `relevamiento: "brief.${key}[0].${attribute}" must be a non-empty string`,
        );
      });
    }

    for (const attribute of optional) {
      it(`brief.${key}[0].${attribute} is optional, but if present it must be text`, () => {
        const without = withItem(key, (item) => delete item[attribute]);
        assert.equal(parse(without)[key][0][attribute], undefined);
        failsWith(
          withItem(key, (item) => (item[attribute] = ' ')),
          `relevamiento: "brief.${key}[0].${attribute}" must be a non-empty string`,
        );
      });
    }

    it(`an unconfirmed item of brief.${key} with a bad form fails too`, () => {
      const d = copyOf();
      const last = d.brief[key].length - 1;
      delete d.brief[key][last][required[0]];
      failsWith(d, `relevamiento: "brief.${key}[${last}].${required[0]}" must be a non-empty string`);
    });
  }

  it('a testimonial author must be an object with given and, optionally, family', () => {
    failsWith(
      withItem('testimonials', (t) => (t.author = 'Marta García López')),
      'relevamiento: "brief.testimonials[0].author" must be an object',
    );
    failsWith(
      withItem('testimonials', (t) => delete t.author),
      'relevamiento: "brief.testimonials[0].author" must be an object',
    );
    failsWith(
      withItem('testimonials', (t) => delete t.author.given),
      'relevamiento: "brief.testimonials[0].author.given" must be a non-empty string',
    );
    failsWith(
      withItem('testimonials', (t) => (t.author.nickname = 'Marti')),
      'relevamiento: "brief.testimonials[0].author.nickname" is not a known field (typo?)',
    );
    failsWith(
      withItem('testimonials', (t) => (t.author.family = '')),
      'relevamiento: "brief.testimonials[0].author.family" must be a non-empty string',
    );
  });

  it('a misspelled key of a team member fails, not dropped', () => {
    failsWith(
      withItem('team', (m) => (m.foto = 'lucia.jpg')),
      'relevamiento: "brief.team[0].foto" is not a known field (typo?)',
    );
  });
});

describe('the author is published as first name and initial (AC-10, D4)', () => {
  const author = (value) => parse(withItem('testimonials', (t) => (t.author = value))).testimonials[0].author;

  it('"Marta García López" is published as "Marta G."', () => {
    assert.equal(author({ given: 'Marta', family: 'García López' }), 'Marta G.');
  });

  it('a given name of two words keeps both: "Ana María Pérez" is "Ana María P."', () => {
    assert.equal(author({ given: 'Ana María', family: 'Pérez' }), 'Ana María P.');
  });

  it('without family only the given name is published', () => {
    assert.equal(author({ given: 'Marta' }), 'Marta');
  });

  it('the initial is the first character as a reader sees it, in capitals', () => {
    assert.equal(author({ given: 'Marta', family: 'álvarez' }), 'Marta Á.');
    assert.equal(author({ given: '  Marta ', family: '  ñandú ' }), 'Marta Ñ.');
  });
});

describe('a testimonial taken from a review platform fails (FR-006)', () => {
  const source = (value) => withItem('testimonials', (t) => (t.source = value));
  const PLATFORM =
    'names a review platform: testimonials come from the client, never from Google, Maps or a review site';

  for (const value of [
    'Reseña de Google',
    'Google Maps, 5 estrellas',
    'maps: ficha del negocio',
    'https://www.tripadvisor.com.ar/Restaurant_Review',
    'https://www.facebook.com/negocio/reviews',
    'opiniones_google.txt',
    'googlemaps.txt',
    'maps_opiniones.txt',
    'Trip Advisor',
    'Reseña de Yelp',
    'yelp_2026.txt',
    'Trustpilot',
    'Booking',
    'https://www.booking.com/hotel/ar/inventado.html',
    'Mercado Libre',
    'mercadolibre.txt',
    'https://g.page/r/inventado',
    'reseñas de Facebook',
    'opiniones-facebook.txt',
    'https://fb.com/negocio/reviews',
    // The same letters written another way: full width, an accent apart, and Cyrillic that looks Latin.
    'Ｇｏｏｇｌｅ',
    'resen\u0303as de Facebook',
    'G\u043E\u043Egle',
  ]) {
    it(`source "${value}" fails`, () => {
      failsWith(source(value), `relevamiento: "brief.testimonials[0].source" ${PLATFORM}`);
    });
  }

  for (const value of ['Reseña de Google', 'Vía Trustpilot', 'Opinión en Facebook']) {
    it(`context "${value}" fails`, () => {
      failsWith(
        withItem('testimonials', (t) => (t.context = value)),
        `relevamiento: "brief.testimonials[0].context" ${PLATFORM}`,
      );
    });
  }

  it('an unconfirmed testimonial from a review platform fails too', () => {
    const d = copyOf();
    d.brief.testimonials[2].source = 'Reseña de Google';
    failsWith(d, `relevamiento: "brief.testimonials[2].source" ${PLATFORM}`);
  });

  it('a source from the client passes, and the rule is only for testimonials', () => {
    assert.doesNotThrow(() => parse(source('Mensaje de WhatsApp de la clienta, reenviado por el negocio')));
    for (const value of [
      'Mensaje de Facebook de la clienta',
      'opiniones-clientes.txt',
      'bitmaps.txt',
      'lookbooking.txt',
    ])
      assert.doesNotThrow(() => parse(source(value)), value);
    assert.doesNotThrow(() => parse(withItem('testimonials', (t) => (t.context = 'Clienta desde 2019'))));
    assert.doesNotThrow(() => parse(withItem('team', (m) => (m.source = 'Perfil de Google del negocio'))));
  });
});

describe('the data reaches a section escaped, and nothing else (AC-1, AC-2, AC-10)', () => {
  let copy;
  let html;
  let files;
  before(async () => {
    copy = await templateCopy(['about/ConTodo']);
    const { data } = await fixtureData('people');
    const out = path.join(copy, 'out-people');
    const built = buildSite({ data, out, site: copy, composition: ['about/ConTodo'] });
    assert.equal(built.status, 0, built.output);
    html = await readFile(path.join(out, 'index.html'), 'utf8');
    files = await Promise.all((await listFiles(out)).map(async (f) => [f, await readFile(f, 'utf8')]));
  });
  after(() => copy && removeCopy(copy));

  it('the confirmed team, prices and testimonials are in the section', () => {
    for (const text of ['Lucía Ferreyra', 'Tomás Ferreyra', 'Lustrador', 'Desde $ 450.000', 'A consultar', 'Marta G.'])
      assert.ok(html.includes(text), text);
  });

  it('markup, ampersands and quotes in the texts are escaped', () => {
    assert.ok(!html.includes('<script>alert(1)</script>'), 'no raw script');
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), 'escaped script');
    assert.ok(!html.includes('<b>de roble</b>') && !html.includes('<i>justo</i>'), 'no raw markup');
    assert.ok(html.includes('&amp; más'), 'escaped ampersand');
    assert.ok(!html.includes('"detalles"'), 'no raw quotes');
  });

  it('no text of an unconfirmed item and no full surname reach any file of dist/', () => {
    for (const [file, content] of files) {
      for (const text of [...HIDDEN, 'García', 'López'])
        assert.ok(!content.includes(text), `${text} in ${path.basename(file)}`);
    }
  });

  it('nothing of these lists reaches the JSON-LD', () => {
    const graphs = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.equal(graphs.length, 1);
    for (const text of ['Lucía', 'Tomás', 'Mesa de 6', '450.000', 'Marta', 'perfecta'])
      assert.ok(!graphs[0].includes(text), text);
  });
});
