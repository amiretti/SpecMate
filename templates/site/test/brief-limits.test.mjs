// Rules (US-22 FR-007, AC-7, AC-8, D3; #75; the new lists of FR-001): every publishable text of the brief has a maximum length, counted in
// characters as a reader sees them (graphemes), not bytes nor UTF-16 units, on the trimmed text. A text at its limit
// passes; one character more fails the build naming the path, the length and the limit. The limit applies to an
// unconfirmed datum too: its form is checked like the rest of the schema.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_CHARACTER_CODE_POINTS, parseRelevamiento, TEXT_LIMITS } from '../src/lib/site.ts';
import { readExample, root } from './lib/build.mjs';

const CONFIRMED = 'fixture: cliente inventado, por WhatsApp, 2026-01-01';
const SOURCED = { source: 'fixture: formulario', confirmedBy: CONFIRMED };
const parse = (input) => parseRelevamiento(input, { root });

/** The address example plus one of each optional text the example lacks, so every limit has a field to land on. */
function base() {
  const d = readExample('address');
  d.brief.areaServed = [{ name: 'Barrio Inventado', ...SOURCED }];
  d.brief.credentials = [{ label: 'Matrícula', value: 'MP 0000', ...SOURCED }];
  d.brief.sections = [
    { id: 'servicios', title: 'Servicios', body: 'Un texto inventado.', ...SOURCED },
    { id: 'lista', title: 'Lista', items: ['Uno inventado'], ...SOURCED },
  ];
  d.brief.logo = { light: 'src/assets/brand/logo-claro.svg', alt: 'Logo inventado', ...SOURCED };
  d.brief.team = [{ name: 'Persona Inventada', role: 'Oficio', bio: 'Una bio inventada.', ...SOURCED }];
  d.brief.prices = [{ concept: 'Servicio', price: '$ 1.000', detail: 'Un detalle inventado.', ...SOURCED }];
  d.brief.testimonials = [
    { text: 'Un testimonio inventado.', author: { given: 'Ana', family: 'Inventada' }, context: 'Clienta', ...SOURCED },
  ];
  return d;
}

/** Each limit: its path in error messages, its value, and how to set that text on the brief. */
const CASES = [
  ['brief.name.text', 60, (b, v) => (b.name.text = v)],
  ['brief.tagline.text', 120, (b, v) => (b.tagline.text = v)],
  ['brief.about.text', 1000, (b, v) => (b.about.text = v)],
  ['brief.sections[0].title', 80, (b, v) => (b.sections[0].title = v)],
  ['brief.sections[0].body', 1000, (b, v) => (b.sections[0].body = v)],
  ['brief.sections[1].items[0]', 120, (b, v) => (b.sections[1].items[0] = v)],
  ['brief.faq[0].question', 160, (b, v) => (b.faq[0].question = v)],
  ['brief.faq[0].answer', 600, (b, v) => (b.faq[0].answer = v)],
  ['brief.credentials[0].label', 60, (b, v) => (b.credentials[0].label = v)],
  ['brief.credentials[0].value', 120, (b, v) => (b.credentials[0].value = v)],
  ['brief.hours[0].label', 60, (b, v) => (b.hours[0].label = v)],
  ['brief.areaServed[0].name', 80, (b, v) => (b.areaServed[0].name = v)],
  ['brief.address.street', 120, (b, v) => (b.address.street = v)],
  ['brief.address.locality', 80, (b, v) => (b.address.locality = v)],
  ['brief.address.region', 80, (b, v) => (b.address.region = v)],
  ['brief.address.postalCode', 20, (b, v) => (b.address.postalCode = v)],
  ['brief.address.country', 60, (b, v) => (b.address.country = v)],
  ['brief.logo.alt', 160, (b, v) => (b.logo.alt = v)],
  ['brief.image.alt', 160, (b, v) => (b.image.alt = v)],
  ['brief.exampleNotice', 200, (b, v) => (b.exampleNotice = v)],
  ['brief.team[0].name', 80, (b, v) => (b.team[0].name = v)],
  ['brief.team[0].role', 80, (b, v) => (b.team[0].role = v)],
  ['brief.team[0].bio', 400, (b, v) => (b.team[0].bio = v)],
  ['brief.prices[0].concept', 80, (b, v) => (b.prices[0].concept = v)],
  ['brief.prices[0].price', 40, (b, v) => (b.prices[0].price = v)],
  ['brief.prices[0].detail', 200, (b, v) => (b.prices[0].detail = v)],
  ['brief.testimonials[0].text', 400, (b, v) => (b.testimonials[0].text = v)],
  ['brief.testimonials[0].author.given', 40, (b, v) => (b.testimonials[0].author.given = v)],
  ['brief.testimonials[0].author.family', 40, (b, v) => (b.testimonials[0].author.family = v)],
  ['brief.testimonials[0].context', 80, (b, v) => (b.testimonials[0].context = v)],
];

function withText(set, value) {
  const d = base();
  set(d.brief, value);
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

describe('maximum length of every publishable text (AC-7)', () => {
  it('the base brief of this test is valid', () => {
    assert.doesNotThrow(() => parse(base()));
  });

  for (const [at, max, set] of CASES) {
    it(`${at}: ${max} characters pass, ${max + 1} fail naming path and limit`, () => {
      assert.doesNotThrow(() => parse(withText(set, 'a'.repeat(max))));
      failsWith(withText(set, 'a'.repeat(max + 1)), `relevamiento: "${at}" has ${max + 1} characters (max ${max})`);
    });
  }

  it('the display of a phone and of a WhatsApp number: 30 characters', () => {
    const display = (digits) => `+${digits}`.padEnd(30, ' ').replace(/ /g, '.');
    const d = base();
    d.brief.contact.phone.display = display(d.brief.contact.phone.e164.slice(1));
    assert.doesNotThrow(() => parse(d));
    d.brief.contact.whatsapp.display = `${display(d.brief.contact.whatsapp.e164.slice(1))}.`;
    failsWith(d, 'relevamiento: "brief.contact.whatsapp.display" has 31 characters (max 30)');
  });

  it('an unconfirmed datum over its limit fails too: its form is checked', () => {
    const d = base();
    delete d.brief.faq[0].confirmedBy;
    d.brief.faq[0].answer = 'a'.repeat(601);
    failsWith(d, 'relevamiento: "brief.faq[0].answer" has 601 characters (max 600)');
  });

  it('TEXT_LIMITS is the table every limit comes from (data-model.md)', () => {
    assert.deepEqual(Object.fromEntries(Object.entries(TEXT_LIMITS)), {
      name: 60,
      tagline: 120,
      about: 1000,
      differentiator: 280,
      sectionTitle: 80,
      sectionBody: 1000,
      sectionItem: 120,
      faqQuestion: 160,
      faqAnswer: 600,
      credentialLabel: 60,
      credentialValue: 120,
      hoursLabel: 60,
      areaServed: 80,
      street: 120,
      locality: 80,
      region: 80,
      postalCode: 20,
      country: 60,
      phoneDisplay: 30,
      logoAlt: 160,
      exampleNotice: 200,
      teamName: 80,
      teamRole: 80,
      teamBio: 400,
      priceConcept: 80,
      price: 40,
      priceDetail: 200,
      testimonialText: 400,
      authorGiven: 40,
      authorFamily: 40,
      testimonialContext: 80,
      photoAlt: 160,
      galleryCaption: 160,
    });
  });
});

describe('length is counted in characters, not bytes (AC-8)', () => {
  const name = (value) => withText((b, v) => (b.name.text = v), value);

  it('accented letters count one each, composed or decomposed', () => {
    assert.doesNotThrow(() => parse(name('á'.repeat(60))));
    assert.doesNotThrow(() => parse(name('á'.repeat(60))));
    failsWith(name('ñ'.repeat(61)), 'relevamiento: "brief.name.text" has 61 characters (max 60)');
  });

  it('an emoji counts one, even one made of several code points', () => {
    assert.doesNotThrow(() => parse(name('👩‍👩‍👧'.repeat(60))));
    assert.doesNotThrow(() => parse(name('🇦🇷'.repeat(60))));
    failsWith(name('🙂'.repeat(61)), 'relevamiento: "brief.name.text" has 61 characters (max 60)');
  });

  it('the surrounding spaces do not count: the text is trimmed first', () => {
    assert.doesNotThrow(() => parse(name(`  ${'a'.repeat(60)}  `)));
  });

  // Security review of US-22 (Low 1): combining marks do not end a character, so without this a capped text could
  // weigh megabytes. The longest emoji in use (a kiss with two skin tones) has 10 code points.
  it(`a character of more than ${MAX_CHARACTER_CODE_POINTS} code points fails: the cap cannot be inflated`, () => {
    const kiss = '\u{1F469}\u{1F3FB}‍❤️‍\u{1F48B}‍\u{1F468}\u{1F3FC}';
    assert.equal([...kiss].length, MAX_CHARACTER_CODE_POINTS);
    assert.doesNotThrow(() => parse(name(kiss.repeat(60))));
    const zalgo = `a${'́'.repeat(MAX_CHARACTER_CODE_POINTS)}`;
    failsWith(
      name(`Panadería ${zalgo}`),
      `relevamiento: "brief.name.text" has a character of ${MAX_CHARACTER_CODE_POINTS + 1} code points (max ${MAX_CHARACTER_CODE_POINTS})`,
    );
    failsWith(
      withText((b, v) => (b.testimonials[0].text = v), `a${'́'.repeat(5000)}`),
      `relevamiento: "brief.testimonials[0].text" has a character of 5001 code points (max ${MAX_CHARACTER_CODE_POINTS})`,
    );
  });
});
