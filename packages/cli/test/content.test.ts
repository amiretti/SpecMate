// Rules (US-25 FR-004 to FR-007, AC-4, AC-5, AC-7; ADR-0041; contracts/cli.md `specmate content`; T005): the content an
// agent proposes for the site (free sections, team, prices, testimonials, gallery and a-medida sections) is validated
// whole before anything is saved. Every text comes from a text file of the inventory with a quote that is literally in
// it; an item whose quote is not there is rejected naming it, never kept as inferred. Photos are chosen by the number of
// the inventory list. A testimonial never comes from a review platform and its author has a given name. Nothing proposed
// is confirmed without Harvi, and only what Harvi confirmed reaches the brief, with its source and confirmedBy.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  parseRelevamiento,
  COMPONENT_NAME as TEMPLATE_COMPONENT_NAME,
  namesReviewPlatform as templateNamesReviewPlatform,
} from '../../../templates/site/src/lib/site.ts';
import { InvalidChoiceError } from '../src/domain/choice.ts';
import {
  authorNotices,
  COMPONENT_NAME,
  type ContentItem,
  type ContentProposal,
  type ContentStep,
  confirmContent,
  contentForBrief,
  contentSources,
  emptyContent,
  InvalidContentProposalError,
  InvalidContentStepError,
  inventoryPhotos,
  lowResolutionFor,
  mergeContent,
  namesReviewPlatform,
  PHOTO_MAX_BYTES,
  PHOTO_MIN_WIDTH,
  type PhotoEntry,
  parseContentProposal,
  parseContentStep,
  parseTarget,
  pendingTargets,
  photoCopy,
  photoFileProblem,
  publishedAuthor,
  removeContent,
  requireCustomSections,
  verifyQuotes,
} from '../src/domain/content.ts';
import { SpecmateError } from '../src/domain/errors.ts';

const TEMPLATE_ROOT = fileURLToPath(new URL('../../../templates/site/', import.meta.url));
/** The invented brief of the template, to read with its own schema what the CLI builds. */
const TEMPLATE_BRIEF = JSON.parse(await readFile(`${TEMPLATE_ROOT}relevamiento.json`, 'utf8')).brief;
const SHA = (c: string) => c.repeat(64);
const entry = (path: string, kind: string, extra: Record<string, unknown> = {}) => ({
  path,
  kind,
  detectedKind: kind,
  notices: [],
  ...extra,
});
const INVENTORY = {
  version: 1,
  entries: [
    entry('.env', 'secret'),
    entry('catalogo.pdf', 'text'),
    entry('fotos/ana.jpg', 'photo', { sha256: SHA('a'), width: 2000, height: 1500 }),
    entry('fotos/anim.gif', 'photo', { sha256: SHA('d'), width: 2000, height: 1500 }),
    entry('fotos/chica.png', 'photo', { sha256: SHA('b'), width: 400, height: 300, notices: ['low-resolution'] }),
    entry('fotos/enorme.jpg', 'photo', { sha256: SHA('f'), width: 20000, height: 20000, notices: ['too-many-pixels'] }),
    entry('fotos/mediana.webp', 'photo', { sha256: SHA('c'), width: 1000, height: 800 }),
    entry('fotos/rota.jpg', 'photo', { sha256: SHA('e'), notices: ['unreadable'] }),
    entry('fotos/sin-hash.jpg', 'photo', { width: 2000, height: 1500 }),
    entry('fotos/vieja.jpg', 'photo', { status: 'gone' }),
    entry('opiniones-google.txt', 'text'),
    entry('precios.md', 'prices'),
    entry('textos/info.txt', 'text'),
  ],
};
const SOURCES = contentSources(INVENTORY);
const PHOTOS = inventoryPhotos(INVENTORY);
const number = (file: string) => PHOTOS.findIndex((photo) => photo.file === file) + 1;

const QUOTE = 'Ana es la mecánica del taller';
const freeText = {
  value: { title: 'Servicios', items: ['Cambio de aceite'] },
  source: 'textos/info.txt',
  quote: QUOTE,
};
const member = { value: { name: 'Ana', role: 'Mecánica' }, source: 'textos/info.txt', quote: QUOTE };
const price = { value: { concept: 'Cambio de aceite', price: '$ 10.000' }, source: 'precios.md', quote: QUOTE };
const testimonial = {
  value: { text: 'Muy buena atención', author: { given: 'Marta', family: 'Gómez' } },
  source: 'textos/info.txt',
  quote: QUOTE,
};
const shot = () => ({ photo: number('fotos/ana.jpg'), alt: 'Elevador con un auto', caption: 'El taller' });

const propose = (input: unknown): ContentProposal => parseContentProposal(input, SOURCES, PHOTOS);
const rejects = (input: unknown, at: string, problem?: string) => {
  let error: unknown;
  try {
    propose(input);
  } catch (caught) {
    error = caught;
  }
  // A photo number out of range fails as any choice by number (choice.ts); both are SpecmateErrors, exit 1.
  expect(error, at).toBeInstanceOf(SpecmateError);
  expect((error as Error).message).toContain(at ? `proposal.${at}` : 'proposal:');
  if (problem) expect((error as Error).message).toContain(problem);
};

describe('the inventory as content sees it', () => {
  it('sources are the text, prices and brand files still there; never a secret or a photo', () => {
    expect([...SOURCES].sort()).toEqual(['catalogo.pdf', 'opiniones-google.txt', 'precios.md', 'textos/info.txt']);
  });

  it('photos are the photo files still there, numbered in inventory order, with what the inventory took', () => {
    expect(PHOTOS.map((photo) => photo.file)).toEqual([
      'fotos/ana.jpg',
      'fotos/anim.gif',
      'fotos/chica.png',
      'fotos/enorme.jpg',
      'fotos/mediana.webp',
      'fotos/rota.jpg',
      'fotos/sin-hash.jpg',
    ]);
    expect(PHOTOS[0]).toEqual({ file: 'fotos/ana.jpg', sha256: SHA('a'), width: 2000, notices: [] });
    expect(PHOTOS[6]).toEqual({ file: 'fotos/sin-hash.jpg', width: 2000, notices: [] });
    expect(PHOTOS[5]).toEqual({ file: 'fotos/rota.jpg', sha256: SHA('e'), notices: ['unreadable'] });
    expect(inventoryPhotos(undefined)).toEqual([]);
  });

  it('a malformed entry keeps only what is well formed', () => {
    const odd = { version: 1, entries: [entry('a.jpg', 'photo', { sha256: 3, width: '9', notices: 'x' })] };
    expect(inventoryPhotos(odd)).toEqual([{ file: 'a.jpg', notices: [] }]);
  });
});

describe('low resolution is a notice, by use (FR-006)', () => {
  it('the thresholds are the widths the template publishes: 480 px for the team, 1600 px for the gallery and the cover (US-15 FR-002)', () => {
    expect(PHOTO_MIN_WIDTH).toEqual({ team: 480, gallery: 1600, cover: 1600 });
  });

  it.each([
    [2000, []],
    [1599, ['gallery', 'cover']],
    [479, ['team', 'gallery', 'cover']],
    [undefined, ['team', 'gallery', 'cover']],
  ] as const)('a photo %s px wide is low for %j', (width, uses) => {
    const photo: PhotoEntry = { file: 'f.jpg', notices: [], ...(width === undefined ? {} : { width }) };
    expect(lowResolutionFor(photo)).toEqual(uses);
  });
});

describe('a valid proposal (contracts/cli.md)', () => {
  it('takes the six destinations, every item found, with its source, quote and photo', () => {
    const proposal = propose({
      sections: [freeText, { ...freeText, value: { title: 'Nosotros', text: 'Un taller de barrio' } }],
      team: [
        { ...member, value: { ...member.value, bio: 'Veinte años de oficio' }, photo: 1, alt: 'Ana en el taller' },
      ],
      prices: [{ ...price, value: { ...price.value, detail: 'Con filtro' } }],
      testimonials: [{ ...testimonial, value: { ...testimonial.value, context: 'Clienta' } }],
      gallery: [shot(), { photo: number('fotos/mediana.webp'), alt: 'El frente' }],
      custom: {
        Carta: { value: { title: 'Vinos por copa', items: ['Malbec'] }, source: 'textos/info.txt', quote: QUOTE },
      },
    });
    expect(proposal.lists.sections).toHaveLength(2);
    expect(proposal.lists.team?.[0]).toEqual({
      value: { name: 'Ana', role: 'Mecánica', bio: 'Veinte años de oficio' },
      source: 'textos/info.txt',
      quote: QUOTE,
      photo: { file: 'fotos/ana.jpg', sha256: SHA('a'), alt: 'Ana en el taller' },
      state: 'found',
    });
    expect(proposal.lists.gallery).toEqual([
      {
        value: { caption: 'El taller' },
        source: 'fotos/ana.jpg',
        photo: { file: 'fotos/ana.jpg', sha256: SHA('a'), alt: 'Elevador con un auto' },
        state: 'found',
      },
      {
        value: {},
        source: 'fotos/mediana.webp',
        photo: { file: 'fotos/mediana.webp', sha256: SHA('c'), alt: 'El frente' },
        state: 'found',
      },
    ]);
    expect(proposal.custom?.Carta?.value).toEqual({ title: 'Vinos por copa', items: ['Malbec'] });
    // Every text item has its quote to check; a testimonial also has its own text, which must be literal in the file.
    expect(proposal.checks.map((check) => check.at)).toEqual([
      'sections[0].quote',
      'sections[1].quote',
      'team[0].quote',
      'prices[0].quote',
      'testimonials[0].quote',
      'testimonials[0].value.text',
      'custom.Carta.quote',
    ]);
    expect(proposal.notices).toEqual(['gallery[1].photo: fotos/mediana.webp is under 1600 px wide: low resolution']);
  });

  it('trims the texts and leaves an absent destination out', () => {
    const proposal = propose({ prices: [{ ...price, value: { concept: '  Lavado ', price: ' $ 5 ' } }] });
    expect(proposal.lists.prices?.[0]?.value).toEqual({ concept: 'Lavado', price: '$ 5' });
    expect(proposal.lists).not.toHaveProperty('team');
    expect(proposal.custom).toBeUndefined();
  });

  it('a testimonial author without a family name is valid', () => {
    const proposal = propose({
      testimonials: [{ ...testimonial, value: { text: 'Excelente', author: { given: 'Luis' } } }],
    });
    expect(proposal.lists.testimonials?.[0]?.value).toEqual({ text: 'Excelente', author: { given: 'Luis' } });
  });

  it('a team photo under 480 px is a notice, never a rejection', () => {
    const proposal = propose({ team: [{ ...member, photo: number('fotos/chica.png'), alt: 'Ana' }] });
    expect(proposal.notices).toEqual(['team[0].photo: fotos/chica.png is under 480 px wide: low resolution']);
  });

  it('a photo whose size the inventory does not know is a notice', () => {
    const proposal = parseContentProposal({ gallery: [{ photo: 1, alt: 'Una foto' }] }, SOURCES, [
      { file: 'f.jpg', sha256: SHA('a'), notices: [] },
    ]);
    expect(proposal.notices).toEqual(['gallery[0].photo: f.jpg has no known size: check its resolution']);
  });
});

describe('the proposal is rejected whole, naming the field (AC-4, FR-004)', () => {
  it.each<[string, unknown, string, string?]>([
    ['not an object', [], '', 'must be an object'],
    ['an unknown destination', { faq: [] }, 'faq', 'is not a known key'],
    ['a destination that is not a list', { team: {} }, 'team', 'must be a list'],
    ['custom that is not an object', { custom: [] }, 'custom', 'must be an object'],
    ['an item that is not an object', { team: ['Ana'] }, 'team[0]', 'must be an object'],
    ['an unknown key of an item', { team: [{ ...member, extra: 1 }] }, 'team[0].extra', 'is not a known key'],
    ['a photo on a price', { prices: [{ ...price, photo: 1 }] }, 'prices[0].photo', 'is not a known key'],
    ['a value that is not an object', { team: [{ ...member, value: 'Ana' }] }, 'team[0].value', 'must be an object'],
    ['an unknown key of a value', { team: [{ ...member, value: { ...member.value, age: 3 } }] }, 'team[0].value.age'],
    [
      'a missing required text',
      { team: [{ ...member, value: { name: 'Ana' } }] },
      'team[0].value.role',
      'must be text',
    ],
    [
      'an empty text',
      { team: [{ ...member, value: { name: '  ', role: 'x' } }] },
      'team[0].value.name',
      'must be text',
    ],
    [
      'a text that is not a string',
      { prices: [{ ...price, value: { concept: 1, price: 'x' } }] },
      'prices[0].value.concept',
    ],
    [
      'a section with text and items',
      { sections: [{ ...freeText, value: { title: 'T', text: 'a', items: ['b'] } }] },
      'sections[0].value',
      'either text or items',
    ],
    [
      'a section with neither',
      { sections: [{ ...freeText, value: { title: 'T' } }] },
      'sections[0].value',
      'either text or items',
    ],
    [
      'items that are not a list',
      { sections: [{ ...freeText, value: { title: 'T', items: 'a' } }] },
      'sections[0].value.items',
      'non-empty list',
    ],
    [
      'an empty list of items',
      { sections: [{ ...freeText, value: { title: 'T', items: [] } }] },
      'sections[0].value.items',
      'non-empty list',
    ],
    [
      'an item of a list that is not text',
      { sections: [{ ...freeText, value: { title: 'T', items: ['a', 2] } }] },
      'sections[0].value.items[1]',
    ],
    ['a missing source', { team: [{ value: member.value, quote: QUOTE }] }, 'team[0].source', 'must be text'],
    [
      'a source out of the inventory',
      { team: [{ ...member, source: 'otro.txt' }] },
      'team[0].source',
      'is not a text file of the inventory',
    ],
    [
      'a source that is a secret',
      { team: [{ ...member, source: '.env' }] },
      'team[0].source',
      'is not a text file of the inventory',
    ],
    [
      'a source that is not .txt or .md',
      { team: [{ ...member, source: 'catalogo.pdf' }] },
      'team[0].source',
      'cannot be read as text',
    ],
    [
      'a missing quote',
      { team: [{ value: member.value, source: 'textos/info.txt' }] },
      'team[0].quote',
      'must be text',
    ],
    [
      'a quote too short to prove anything',
      { team: [{ ...member, quote: 'Ana' }] },
      'team[0].quote',
      'shorter than 12',
    ],
    ['a quote too long', { team: [{ ...member, quote: `${QUOTE} `.repeat(20) }] }, 'team[0].quote', 'longer than 300'],
    ['a custom name that is not a component name', { custom: { carta: freeText } }, 'custom.carta', 'component name'],
    ['a custom entry that is not an object', { custom: { Carta: 'x' } }, 'custom.Carta', 'must be an object'],
  ])('%s', (_case, input, at, problem) => {
    rejects(input, at, problem);
  });

  it('a lone surrogate is not well-formed text', () => {
    rejects(
      { team: [{ ...member, value: { name: String.fromCharCode(0xd800), role: 'x' } }] },
      'team[0].value.name',
      'well-formed',
    );
  });

  it('control or invisible characters, and a text shaped like a secret, are rejected', () => {
    rejects(
      { team: [{ ...member, value: { name: `A${String.fromCharCode(0x202e)}na`, role: 'x' } }] },
      'team[0].value.name',
      'invisible',
    );
    rejects({ prices: [{ ...price, quote: `clave ${'Z'.repeat(30)} del taller` }] }, 'prices[0].quote', 'secret');
  });
});

describe('every text has the limit of the brief (TEXT_LIMITS)', () => {
  const long = (n: number) => 'a '.repeat(n).slice(0, n);
  it.each([
    ['sections', { ...freeText, value: { title: long(81), items: ['a'] } }, 'sections[0].value.title', 80],
    ['sections', { ...freeText, value: { title: 'T', text: long(1001) } }, 'sections[0].value.text', 1000],
    ['sections', { ...freeText, value: { title: 'T', items: [long(121)] } }, 'sections[0].value.items[0]', 120],
    ['team', { ...member, value: { name: long(81), role: 'r' } }, 'team[0].value.name', 80],
    ['team', { ...member, value: { name: 'n', role: long(81) } }, 'team[0].value.role', 80],
    ['team', { ...member, value: { name: 'n', role: 'r', bio: long(401) } }, 'team[0].value.bio', 400],
    ['team', { ...member, photo: 1, alt: long(161) }, 'team[0].alt', 160],
    ['prices', { ...price, value: { concept: long(81), price: '1' } }, 'prices[0].value.concept', 80],
    ['prices', { ...price, value: { concept: 'c', price: long(41) } }, 'prices[0].value.price', 40],
    ['prices', { ...price, value: { concept: 'c', price: '1', detail: long(201) } }, 'prices[0].value.detail', 200],
    [
      'testimonials',
      { ...testimonial, value: { text: long(401), author: { given: 'M' } } },
      'testimonials[0].value.text',
      400,
    ],
    [
      'testimonials',
      { ...testimonial, value: { text: 't', author: { given: long(41) } } },
      'testimonials[0].value.author.given',
      40,
    ],
    [
      'testimonials',
      { ...testimonial, value: { text: 't', author: { given: 'M', family: long(41) } } },
      'testimonials[0].value.author.family',
      40,
    ],
    [
      'testimonials',
      { ...testimonial, value: { text: 't', author: { given: 'M' }, context: long(81) } },
      'testimonials[0].value.context',
      80,
    ],
    ['gallery', { ...shot(), alt: long(161) }, 'gallery[0].alt', 160],
    ['gallery', { ...shot(), caption: long(161) }, 'gallery[0].caption', 160],
  ] as const)('%s: %s over the limit', (destination, item, at, max) => {
    rejects({ [destination]: [item] }, at, `longer than ${max} characters`);
  });
});

describe('testimonials (AC-5, FR-005; #113, #114)', () => {
  it('one whose source names a review platform is rejected naming it', () => {
    rejects(
      { testimonials: [{ ...testimonial, source: 'opiniones-google.txt' }] },
      'testimonials[0].source',
      'review platform',
    );
  });

  it('one whose author has no given name is rejected naming it', () => {
    rejects(
      { testimonials: [{ ...testimonial, value: { text: 't', author: { family: 'Gómez' } } }] },
      'testimonials[0].value.author.given',
    );
    rejects(
      { testimonials: [{ ...testimonial, value: { text: 't', author: 'Marta Gómez' } }] },
      'testimonials[0].value.author',
      'must be an object',
    );
    rejects(
      { testimonials: [{ ...testimonial, value: { text: 't', author: { given: 'M', middle: 'x' } } }] },
      'testimonials[0].value.author.middle',
    );
  });

  it('one whose context names a review platform is rejected naming it (#113)', () => {
    const context = (value: string) => ({
      testimonials: [{ ...testimonial, value: { ...testimonial.value, context: value } }],
    });
    rejects(context('Reseña de Google'), 'testimonials[0].value.context', 'review platform');
    expect(() => parseContentProposal(context('Clienta desde 2019'), SOURCES, PHOTOS)).not.toThrow();
  });

  it('the guard is the one of the template, as written in site.ts', () => {
    // The code and not only some results: a platform added to one side alone fails here.
    expect(String(namesReviewPlatform)).toBe(String(templateNamesReviewPlatform));
    for (const source of [
      'google.txt',
      'Maps/opiniones.md',
      'TripAdvisor.txt',
      'facebook.com/x/reviews.txt',
      // An underscore is a letter for \b, and a joined name has no boundary (security review of US-25, M3).
      'opiniones_google.txt',
      'google_reviews.txt',
      'googlemaps.txt',
      'maps_opiniones.txt',
      'tripadvisor_2026.md',
      // #113: more platforms, and the same letters written another way.
      'Reseña de Yelp',
      'Trustpilot',
      'Booking',
      'Mercado Libre',
      'g.page/inventado',
      'reseñas de Facebook',
      'fb.com/x/reviews',
      'G\u043E\u043Egle',
    ])
      expect(namesReviewPlatform(source), source).toBe(true);
    for (const source of ['opiniones-clientes.txt', 'отзыв.txt', 'mapsa.txt', 'bitmaps.txt', 'Mensaje de Facebook'])
      expect(namesReviewPlatform(source), source).toBe(false);
  });

  it('a given name of several words without a family name is noticed, not rejected: it is published whole (#114)', () => {
    const notices = (author: Record<string, string>) =>
      parseContentProposal(
        { testimonials: [{ ...testimonial, value: { ...testimonial.value, author } }] },
        SOURCES,
        PHOTOS,
      ).notices;
    expect(notices({ given: 'Marta Gómez' })).toEqual([
      'testimonials[0].value.author.given: "Marta Gómez" is published whole: if it holds the family name, propose it apart in family',
    ]);
    expect(notices({ given: 'Ana María', family: 'Gómez' })).toEqual([]);
    expect(notices({ given: 'Marta' })).toEqual([]);
  });

  it('a confirmed author that may publish a family name whole is said, by its number (#114)', () => {
    const item = (author: Record<string, string>, state = 'confirmed') => ({
      value: { text: 't', author },
      source: 'a.txt',
      quote: 'una cita larga',
      state,
    });
    const step = {
      ...emptyContent(),
      testimonials: [item({ given: 'Marta' }), item({ given: 'Lucía Prueba' }), item({ given: 'Ana Gil' }, 'found')],
    } as unknown as ContentStep;
    expect(authorNotices(step)).toHaveLength(1);
    expect(authorNotices(step)[0]).toContain('testimonials2: "Lucía Prueba"');
  });

  it('the author shown to confirm is the one the template publishes', () => {
    const publish = (author: object) =>
      parseRelevamiento(
        {
          $schemaVersion: 1,
          brief: { ...TEMPLATE_BRIEF, testimonials: [{ text: 't', author, source: 'a.txt', confirmedBy: BY }] },
        },
        { root: TEMPLATE_ROOT },
      ).testimonials[0]?.author;
    for (const author of [
      { given: 'Marta', family: 'gómez' },
      { given: 'Marta Gómez' },
      { given: 'Ana María', family: 'Ñandú' },
    ])
      expect(publishedAuthor(author)).toBe(publish(author));
  });

  it('the component name of a custom section is the one of the template', () => {
    expect(String(COMPONENT_NAME)).toBe(String(TEMPLATE_COMPONENT_NAME));
  });
});

describe('photos, by the number of the inventory list (FR-006)', () => {
  it.each([
    ['a number out of range', { gallery: [{ photo: 99, alt: 'a' }] }, 'gallery[0].photo', 'between 1 and 7'],
    [
      'a number that is not whole',
      { gallery: [{ photo: 1.5, alt: 'a' }] },
      'gallery[0].photo',
      'positive whole number',
    ],
    [
      'a path instead of a number',
      { gallery: [{ photo: 'fotos/ana.jpg', alt: 'a' }] },
      'gallery[0].photo',
      'must be the number',
    ],
    ['a missing photo in the gallery', { gallery: [{ alt: 'a' }] }, 'gallery[0].photo', 'must be the number'],
    [
      'a format the site does not publish',
      { gallery: [{ photo: number('fotos/anim.gif'), alt: 'a' }] },
      'gallery[0].photo',
      'png, jpg, jpeg or webp',
    ],
    [
      'a photo without a hash',
      { gallery: [{ photo: number('fotos/sin-hash.jpg'), alt: 'a' }] },
      'gallery[0].photo',
      'run specmate inventory',
    ],
    [
      'a photo the inventory could not read',
      { gallery: [{ photo: number('fotos/rota.jpg'), alt: 'a' }] },
      'gallery[0].photo',
      'unreadable',
    ],
    [
      'a photo with too many pixels',
      { gallery: [{ photo: number('fotos/enorme.jpg'), alt: 'a' }] },
      'gallery[0].photo',
      'too-many-pixels',
    ],
    ['a gallery photo without alt', { gallery: [{ photo: 1 }] }, 'gallery[0].alt', 'must be text'],
    [
      'a gallery item with a source',
      { gallery: [{ ...shot(), source: 'textos/info.txt' }] },
      'gallery[0].source',
      'is not a known key',
    ],
    ['a team photo without alt', { team: [{ ...member, photo: 1 }] }, 'team[0].alt', 'must be text'],
    ['an alt without a team photo', { team: [{ ...member, alt: 'Ana' }] }, 'team[0].alt', 'only goes with photo'],
  ])('%s', (_case, input, at, problem) => {
    rejects(input, at, problem);
  });
});

describe('quotes are checked against the files, all at once (AC-4)', () => {
  const texts = new Map<string, { text: string } | { problem: string }>([
    ['textos/info.txt', { text: `Hola.\n${QUOTE}, y Marta nos dijo: muy buena   atención.` }],
    ['precios.md', { problem: 'precios.md is a link or lies outside the client folder: it is not read' }],
  ]);

  it('passes when every quote, and every testimonial text, is literally in its file', () => {
    const { checks } = propose({ team: [member], testimonials: [testimonial] });
    expect(() => verifyQuotes(checks, texts)).not.toThrow();
  });

  it('names every item whose quote is not in its file, or whose file cannot be read; nothing is inferred', () => {
    const { checks } = propose({
      team: [member, { ...member, quote: 'Ana es la dueña del taller' }],
      prices: [price],
      testimonials: [{ ...testimonial, value: { ...testimonial.value, text: 'La mejor del barrio' } }],
    });
    let error: unknown;
    try {
      verifyQuotes(checks, texts);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(InvalidContentProposalError);
    const message = (error as Error).message;
    expect(message).toContain('proposal.team[1].quote: the quote is not in textos/info.txt');
    expect(message).toContain('proposal.prices[0].quote: precios.md is a link');
    expect(message).toContain(
      'proposal.testimonials[0].value.text: the testimonial is not literally in textos/info.txt',
    );
    expect(message).not.toContain('team[0]');
  });

  it('a source no one read counts as not read', () => {
    const { checks } = propose({ team: [member] });
    expect(() => verifyQuotes(checks, new Map())).toThrow('proposal.team[0].quote: textos/info.txt was not read');
  });
});

const BY = 'Harvi, specmate content confirm, 2026-12-13';
const found = (value: Record<string, unknown>, extra: Partial<ContentItem> = {}): ContentItem => ({
  value,
  source: 'textos/info.txt',
  quote: QUOTE,
  state: 'found',
  ...extra,
});
const confirmed = (value: Record<string, unknown>, extra: Partial<ContentItem> = {}): ContentItem =>
  found(value, { state: 'confirmed', confirmedBy: BY, ...extra });
const photo = (file = 'fotos/ana.jpg', sha = SHA('a'), alt = 'Ana') => ({ file, sha256: sha, alt });
const galleryItem = (state: 'found' | 'confirmed', file = 'fotos/ana.jpg', sha = SHA('a')): ContentItem => ({
  value: { caption: 'El taller' },
  source: file,
  photo: { ...photo(file, sha, 'El taller'), ...(state === 'confirmed' ? photoCopy('gallery', file, sha) : {}) },
  state,
  ...(state === 'confirmed' ? { confirmedBy: BY } : {}),
});
const step = (parts: Partial<ContentStep>): ContentStep => ({ ...emptyContent(), ...parts });

describe('steps.content as saved (data-model.md)', () => {
  it('reads back what it writes, and an absent step is empty', () => {
    const saved = step({
      sections: [found({ title: 'S', items: ['a'] })],
      team: [
        confirmed(
          { name: 'Ana', role: 'R' },
          { photo: { ...photo(), ...photoCopy('team', 'fotos/ana.jpg', SHA('a')) } },
        ),
      ],
      prices: [found({ concept: 'c', price: '1' })],
      testimonials: [found({ text: 't', author: { given: 'M' } })],
      gallery: [galleryItem('confirmed'), galleryItem('found')],
      custom: { Carta: found({ title: 'T', text: 'x' }) },
    });
    expect(parseContentStep(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(parseContentStep(undefined)).toEqual(emptyContent());
    expect(parseContentStep({ version: 1 })).toEqual(emptyContent());
  });

  const bad = (patch: Record<string, unknown>) => ({ ...emptyContent(), ...patch });
  it.each<[string, unknown, string, string?]>([
    ['not an object', 'x', 'steps.content', 'must be an object'],
    ['another version', { ...emptyContent(), version: 2 }, 'steps.content.version', 'must be 1'],
    ['an unknown key', bad({ faq: [] }), 'steps.content.faq', 'is not a known key'],
    ['a list that is not a list', bad({ team: {} }), 'steps.content.team', 'must be a list'],
    [
      'an unknown state',
      bad({ team: [{ ...found({ name: 'A', role: 'R' }), state: 'inferred' }] }),
      'steps.content.team[0].state',
    ],
    [
      'confirmed without confirmedBy',
      bad({ team: [found({ name: 'A', role: 'R' }, { state: 'confirmed' })] }),
      'steps.content.team[0].confirmedBy',
    ],
    [
      'found with confirmedBy',
      bad({ team: [found({ name: 'A', role: 'R' }, { confirmedBy: BY })] }),
      'steps.content.team[0].confirmedBy',
    ],
    [
      'a gallery item with a quote',
      bad({ gallery: [{ ...galleryItem('found'), quote: QUOTE }] }),
      'steps.content.gallery[0].quote',
    ],
    [
      'a gallery item without a photo',
      bad({ gallery: [{ ...galleryItem('found'), photo: undefined }] }),
      'steps.content.gallery[0].photo',
    ],
    [
      'a photo that is not an object',
      bad({ gallery: [{ ...galleryItem('found'), photo: 'x' }] }),
      'steps.content.gallery[0].photo',
    ],
    [
      'a photo with a bad hash',
      bad({ gallery: [galleryItem('found', 'fotos/ana.jpg', 'xyz')] }),
      'steps.content.gallery[0].photo.sha256',
    ],
    [
      'a photo with an unknown key',
      bad({ gallery: [{ ...galleryItem('found'), photo: { ...photo(), x: 1 } }] }),
      'steps.content.gallery[0].photo.x',
    ],
    [
      'a confirmed photo not copied',
      bad({ gallery: [{ ...galleryItem('confirmed'), photo: photo() }] }),
      'steps.content.gallery[0].photo.copiedTo',
    ],
    [
      'a found photo already copied',
      bad({
        gallery: [
          { ...galleryItem('found'), photo: { ...photo(), ...photoCopy('gallery', 'fotos/ana.jpg', SHA('a')) } },
        ],
      }),
      'steps.content.gallery[0].photo.copiedTo',
    ],
    [
      'a copy elsewhere',
      bad({ gallery: [{ ...galleryItem('confirmed'), photo: { ...photo(), copiedTo: '../../x.jpg' } }] }),
      'steps.content.gallery[0].photo.copiedTo',
    ],
    [
      'a photo on a price',
      bad({ prices: [found({ concept: 'c', price: '1' }, { photo: photo() })] }),
      'steps.content.prices[0].photo',
    ],
    ['custom that is not an object', bad({ custom: [] }), 'steps.content.custom'],
    [
      'a custom name that is not a component name',
      bad({ custom: { x: found({ title: 'T', text: 'x' }) } }),
      'steps.content.custom.x',
    ],
    ['a value that does not pass', bad({ prices: [found({ concept: 'c' })] }), 'steps.content.prices[0].value.price'],
  ])('%s is rejected naming the field', (_case, saved, at, problem) => {
    let error: unknown;
    try {
      parseContentStep(saved);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(InvalidContentStepError);
    expect((error as Error).message).toContain(at);
    if (problem !== undefined) expect((error as Error).message).toContain(problem);
  });
});

describe('merging a proposal: what Harvi confirmed is never touched (ADR-0041)', () => {
  it('replaces the found items of the destinations it brings, keeps the confirmed ones first and the rest as they were', () => {
    const saved = step({
      team: [found({ name: 'Viejo', role: 'R' }), confirmed({ name: 'Ana', role: 'Mecánica' })],
      prices: [found({ concept: 'c', price: '1' })],
      custom: { Carta: confirmed({ title: 'T', text: 'x' }), Menu: found({ title: 'M', text: 'y' }) },
    });
    const proposal = propose({
      team: [member, { ...member, value: { name: 'Beto', role: 'Chapista' } }],
      custom: { Carta: { ...freeText, value: { title: 'Otra', text: 'z' } }, Vinos: freeText },
    });
    const { step: next, notices } = mergeContent(saved, proposal);
    expect(next.team.map((item) => [item.value.name, item.state])).toEqual([
      ['Ana', 'confirmed'],
      ['Beto', 'found'],
    ]);
    expect(next.prices).toEqual(saved.prices);
    expect(Object.keys(next.custom).sort()).toEqual(['Carta', 'Vinos']);
    expect(next.custom.Carta).toEqual(saved.custom.Carta);
    expect(notices).toEqual([
      'team[0]: already confirmed as it is; not proposed again',
      'custom.Carta: confirmed; remove it first to propose another',
    ]);
  });
});

describe('merging lists only', () => {
  it('a section with items equal to a confirmed one, in another key order, is not proposed again', () => {
    const saved = step({ sections: [confirmed({ items: ['Cambio de aceite'], title: 'Servicios' })] });
    const { step: next, notices } = mergeContent(saved, propose({ sections: [freeText] }));
    expect(next.sections).toEqual(saved.sections);
    expect(next.custom).toEqual({});
    expect(notices).toEqual(['sections[0]: already confirmed as it is; not proposed again']);
  });
});

describe('targets: by destination and the number the show command prints', () => {
  const saved = step({
    team: [found({ name: 'A', role: 'R' }), found({ name: 'B', role: 'R' })],
    custom: { Menu: found({ title: 'M', text: 'y' }), Carta: found({ title: 'T', text: 'x' }) },
  });
  it('reads all, a destination, and a destination with its number (custom in name order)', () => {
    expect(parseTarget('all', saved, false)).toEqual({ destination: 'all' });
    expect(parseTarget('team', saved, false)).toEqual({ destination: 'team' });
    expect(parseTarget('team2', saved, true)).toEqual({ destination: 'team', index: 1 });
    expect(parseTarget('custom1', saved, true)).toEqual({ destination: 'custom', index: 0, name: 'Carta' });
  });
  it.each([
    ['faq1', false, 'is not a destination'],
    ['faq1', true, 'is not a destination'],
    ['all', true, 'needs a destination and its number'],
    ['team', true, 'needs a destination and its number'],
  ])('%s is rejected', (raw, requireNumber, problem) => {
    expect(() => parseTarget(raw, saved, requireNumber)).toThrow(problem);
  });
  it('a number out of range fails as a choice', () => {
    expect(() => parseTarget('team3', saved, true)).toThrow(InvalidChoiceError);
    expect(() => parseTarget('team0', saved, true)).toThrow('between 1 and 2');
  });
  it('lists what is pending by its target', () => {
    expect(pendingTargets(saved)).toEqual(['team1', 'team2', 'custom1', 'custom2']);
  });
});

describe('confirm: only Harvi confirms, and a photo gets its own name (AC-6)', () => {
  it('confirms one item, a destination or all, and names the copies to make', () => {
    const saved = step({
      team: [found({ name: 'A', role: 'R' }, { photo: photo() }), found({ name: 'B', role: 'R' })],
      gallery: [galleryItem('found', 'fotos/mediana.webp', SHA('c'))],
      custom: { Carta: found({ title: 'T', text: 'x' }) },
    });
    const one = confirmContent(saved, { destination: 'team', index: 0 }, BY);
    expect(one.step.team.map((item) => item.state)).toEqual(['confirmed', 'found']);
    expect(one.step.team[0]?.photo).toEqual({
      ...photo(),
      copiedTo: `src/assets/photos/team-${'a'.repeat(8)}.jpg`,
    });
    expect(one.copies).toEqual([
      { at: 'team1', file: 'fotos/ana.jpg', sha256: SHA('a'), name: `team-${'a'.repeat(8)}.jpg` },
    ]);
    const all = confirmContent(saved, { destination: 'all' }, BY);
    expect(pendingTargets(all.step)).toEqual([]);
    expect(all.copies.map((copy) => copy.name)).toEqual([`team-${'a'.repeat(8)}.jpg`, `gallery-${'c'.repeat(8)}.webp`]);
    expect(all.step.custom.Carta).toEqual({ ...saved.custom.Carta, state: 'confirmed', confirmedBy: BY });
    const custom = confirmContent(saved, { destination: 'custom', index: 0, name: 'Carta' }, BY);
    expect(custom.step.custom.Carta?.state).toBe('confirmed');
    expect(confirmContent(saved, { destination: 'team' }, BY).step.team.every((i) => i.state === 'confirmed')).toBe(
      true,
    );
  });

  it('confirming what is already confirmed, or nothing pending, fails naming it', () => {
    const saved = step({ team: [confirmed({ name: 'A', role: 'R' })] });
    expect(() => confirmContent(saved, { destination: 'team', index: 0 }, BY)).toThrow('team1 is already confirmed');
    expect(() => confirmContent(saved, { destination: 'team' }, BY)).toThrow('nothing to confirm in team');
    expect(() => confirmContent(saved, { destination: 'all' }, BY)).toThrow('nothing to confirm');
  });

  it('the copy name is the use and the hash, with the extension in lowercase; never the client name', () => {
    expect(photoCopy('gallery', 'Fotos/Mi Local.JPEG', SHA('9'))).toEqual({
      copiedTo: 'src/assets/photos/gallery-99999999.jpeg',
    });
  });
});

describe('remove: an item leaves, and its copy only when nothing else uses it', () => {
  it('removes a found item, and a confirmed photo whose copy no other item uses', () => {
    const copied = galleryItem('confirmed');
    const saved = step({ gallery: [copied, galleryItem('confirmed', 'fotos/mediana.webp', SHA('c'))] });
    const { step: next, orphan } = removeContent(saved, { destination: 'gallery', index: 0 });
    expect(next.gallery).toHaveLength(1);
    expect(orphan).toBe(`gallery-${'a'.repeat(8)}.jpg`);
  });

  it('keeps the copy another item still uses, and a found item has none', () => {
    const saved = step({ gallery: [galleryItem('confirmed'), galleryItem('confirmed'), galleryItem('found')] });
    expect(removeContent(saved, { destination: 'gallery', index: 0 }).orphan).toBeUndefined();
    expect(removeContent(saved, { destination: 'gallery', index: 2 }).orphan).toBeUndefined();
  });

  it('removes a custom entry by its name', () => {
    const saved = step({ custom: { Carta: found({ title: 'T', text: 'x' }) } });
    expect(removeContent(saved, { destination: 'custom', index: 0, name: 'Carta' }).step.custom).toEqual({});
  });
});

describe('a photo file to copy (FR-006)', () => {
  const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1]);
  const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
  it('accepts a png, jpg or webp whose first bytes say so, up to the limit', () => {
    expect(photoFileProblem('a.jpg', JPG)).toBeUndefined();
    expect(photoFileProblem('a.jpeg', JPG)).toBeUndefined();
    expect(photoFileProblem('a.png', PNG)).toBeUndefined();
  });
  it.each([
    ['a.gif', JPG, 'png, jpg, jpeg or webp'],
    ['a.png', JPG, 'is not a png file'],
    ['a.jpg', new Uint8Array(0), 'is empty'],
    ['a.jpg', new Uint8Array(PHOTO_MAX_BYTES + 1), 'larger than 10 MB'],
  ])('%s is refused', (file, bytes, problem) => {
    expect(photoFileProblem(file, bytes)).toContain(problem);
  });
});

describe('the brief takes only what Harvi confirmed, with its provenance (AC-7, FR-007)', () => {
  it('writes every destination in the shape of the brief', () => {
    const teamPhoto = { ...photo(), ...photoCopy('team', 'fotos/ana.jpg', SHA('a')) };
    const brief = contentForBrief(
      step({
        sections: [
          confirmed({ title: 'Servicios', items: ['Aceite'] }),
          confirmed({ title: 'Servicios', text: 'Todo' }),
          confirmed({ title: 'Galería', text: 'Fotos' }),
          confirmed({ title: '¡¡!!', text: 'x' }),
          found({ title: 'Oculto', text: 'no' }),
        ],
        team: [
          confirmed({ name: 'Ana', role: 'Mecánica', bio: 'Bio' }, { photo: teamPhoto }),
          confirmed({ name: 'Beto', role: 'Chapista' }),
          found({ name: 'Nadie', role: 'x' }),
        ],
        prices: [confirmed({ concept: 'Aceite', price: '$ 1', detail: 'd' }, { source: 'precios.md' })],
        testimonials: [confirmed({ text: 'Bien', author: { given: 'Marta', family: 'Gómez' }, context: 'c' })],
        gallery: [galleryItem('confirmed'), galleryItem('found', 'fotos/mediana.webp', SHA('c'))],
        custom: { Carta: confirmed({ title: 'Vinos', items: ['Malbec'] }), Menu: found({ title: 'M', text: 'no' }) },
      }),
    );
    const prov = { source: 'textos/info.txt', confirmedBy: BY };
    expect(brief).toEqual({
      sections: [
        { id: 'servicios', title: 'Servicios', items: ['Aceite'], ...prov },
        { id: 'servicios-2', title: 'Servicios', body: 'Todo', ...prov },
        { id: 'galeria-2', title: 'Galería', body: 'Fotos', ...prov },
        { id: 'seccion', title: '¡¡!!', body: 'x', ...prov },
      ],
      team: [
        {
          name: 'Ana',
          role: 'Mecánica',
          bio: 'Bio',
          photo: { file: teamPhoto.copiedTo, alt: 'Ana' },
          source: 'textos/info.txt, fotos/ana.jpg',
          confirmedBy: BY,
        },
        { name: 'Beto', role: 'Chapista', ...prov },
      ],
      prices: [{ concept: 'Aceite', price: '$ 1', detail: 'd', source: 'precios.md', confirmedBy: BY }],
      testimonials: [{ text: 'Bien', author: { given: 'Marta', family: 'Gómez' }, context: 'c', ...prov }],
      gallery: [
        {
          file: `src/assets/photos/gallery-${'a'.repeat(8)}.jpg`,
          alt: 'El taller',
          caption: 'El taller',
          source: 'fotos/ana.jpg',
          confirmedBy: BY,
        },
      ],
      custom: { Carta: { title: 'Vinos', items: ['Malbec'], ...prov } },
    });
  });

  it('a destination with nothing confirmed leaves no key, and an empty step adds nothing', () => {
    expect(contentForBrief(step({ team: [found({ name: 'A', role: 'R' })] }))).toEqual({});
    expect(contentForBrief(emptyContent())).toEqual({});
  });

  it('a title that starts with "título" gets an anchor the template accepts (security review of US-25, M1)', () => {
    const titles = ['Título', 'Título', 'Títulos y escrituras', 'Titulo de propiedad'];
    const { sections } = contentForBrief(step({ sections: titles.map((title) => confirmed({ title, text: 'x' })) }));
    expect((sections as { id: string }[]).map(({ id }) => id)).toEqual([
      'seccion-titulo',
      'seccion-titulo-2',
      'titulos-y-escrituras',
      'seccion-titulo-de-propiedad',
    ]);
    const site = parseRelevamiento(
      { $schemaVersion: 1, brief: { ...TEMPLATE_BRIEF, sections } },
      { root: TEMPLATE_ROOT },
    );
    expect(site.sections).toHaveLength(4);
  });

  it('a long title gives an anchor of at most 40 characters, without a trailing hyphen', () => {
    const [section] = contentForBrief(step({ sections: [confirmed({ title: `${'a'.repeat(39)} b`, text: 'x' })] }))
      .sections as { id: string }[];
    expect(section?.id).toBe('a'.repeat(39));
    const [heading] = contentForBrief(
      step({ sections: [confirmed({ title: `Título ${'a'.repeat(24)} ${'b'.repeat(20)}`, text: 'x' })] }),
    ).sections as { id: string }[];
    expect(heading?.id).toBe(`seccion-titulo-${'a'.repeat(24)}`);
  });
});

describe('the cover: the photo of the hero, from the client (T015, AC-10)', () => {
  const cover = (file = 'fotos/ana.jpg', alt = 'El taller de frente') => ({ photo: number(file), alt });

  it('is one photo by its number, with its alt and no caption', () => {
    expect(propose({ cover: [cover()] }).lists.cover).toEqual([
      {
        value: {},
        source: 'fotos/ana.jpg',
        photo: { file: 'fotos/ana.jpg', sha256: SHA('a'), alt: 'El taller de frente' },
        state: 'found',
      },
    ]);
    expect(() => propose({ cover: [cover(), cover('fotos/mediana.webp')] })).toThrow('proposal.cover: takes one photo');
    expect(() => propose({ cover: [{ ...cover(), caption: 'x' }] })).toThrow('proposal.cover[0].caption');
    expect(() => propose({ cover: [{ photo: 1 }] })).toThrow('proposal.cover[0].alt');
    expect(propose({ cover: [cover('fotos/mediana.webp')] }).notices).toEqual([
      'cover[0].photo: fotos/mediana.webp is under 1600 px wide: low resolution',
    ]);
  });

  it('once confirmed it is copied as cover-<sha8> and is the image of the brief, with its provenance', () => {
    const { step: found } = mergeContent(emptyContent(), propose({ cover: [cover()] }));
    expect(contentForBrief(found)).toEqual({});
    const { step: saved, copies } = confirmContent(found, { destination: 'cover' }, BY);
    const name = `cover-${SHA('a').slice(0, 8)}.jpg`;
    expect(copies).toEqual([{ at: 'cover1', file: 'fotos/ana.jpg', sha256: SHA('a'), name }]);
    expect(parseContentStep(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(contentForBrief(saved)).toEqual({
      image: {
        file: `src/assets/photos/${name}`,
        alt: 'El taller de frente',
        source: 'fotos/ana.jpg',
        confirmedBy: BY,
      },
    });
  });

  it('a confirmed one is never replaced by a proposal: it is removed first', () => {
    const { step: found } = mergeContent(emptyContent(), propose({ cover: [cover()] }));
    const { step: saved } = confirmContent(found, { destination: 'all' }, BY);
    const { step: next, notices } = mergeContent(saved, propose({ cover: [cover('fotos/mediana.webp')] }));
    expect(next.cover).toEqual(saved.cover);
    expect(notices).toEqual(['cover: confirmed; remove it first to propose another']);
    expect(removeContent(saved, parseTarget('cover1', saved, true))).toMatchObject({
      step: { cover: [] },
      orphan: `cover-${SHA('a').slice(0, 8)}.jpg`,
    });
  });

  it('a saved step with two covers is not valid; one from before has none', () => {
    const { step: found } = mergeContent(emptyContent(), propose({ cover: [cover()] }));
    expect(() => parseContentStep({ ...found, cover: [...found.cover, ...found.cover] })).toThrow(
      'steps.content.cover: takes one photo',
    );
    expect(parseContentStep({ version: 1 }).cover).toEqual([]);
  });
});

describe('custom content only for an a-medida section of the composition (US-25 T009)', () => {
  const proposal = parseContentProposal({ custom: { Carta: freeText, Mapa: freeText } }, SOURCES, PHOTOS);

  it('passes when every name is there, and when the proposal brings no custom', () => {
    expect(() => requireCustomSections(proposal, ['Mapa', 'Carta'])).not.toThrow();
    expect(() => requireCustomSections(parseContentProposal({}, SOURCES, PHOTOS), [])).not.toThrow();
  });

  it('fails naming the one that is not', () => {
    expect(() => requireCustomSections(proposal, ['Carta'])).toThrow(InvalidContentProposalError);
    expect(() => requireCustomSections(proposal, ['Carta'])).toThrow(
      'proposal.custom.Mapa: the composition has no a-medida section "Mapa"',
    );
  });
});
