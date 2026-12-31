// Rules (US-25 FR-004, FR-006, FR-010; AC-4, AC-6; contracts/cli.md `specmate content`; T006): `specmate content <slug>`
// run as a real process. Without a subcommand it shows each item with its state, source and quote, and the photos of
// the inventory numbered, with the low-resolution notice. `propose` reads the agent's proposal from stdin and saves it
// only when every quote is in its file: one bad item rejects the whole proposal and nothing is written. `confirm` is
// Harvi's; a confirmed photo is copied to the site's src/assets/photos/ under a name of its own (stage, save the step,
// commit), checked against the hash of the inventory and never through a link. `remove` takes an item out and deletes
// its copy when nothing else uses it. Clients are invented (constitution XII).
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { type Fixture, makeFixture, SLUG } from './lib/client-fixture.ts';

const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 1]);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';
const INFO = 'Taller Inventado.\nAna Pérez es la mecánica principal del taller.\nHacemos cambio de aceite y frenos.\n';
const OPINIONS = 'Marta Gómez escribió: "Muy buena atención, volvería siempre".\n';
const sha = (content: string | Uint8Array) => createHash('sha256').update(content).digest('hex');

const FILES: Record<string, { kind: string; content: string | Uint8Array; width?: number }> = {
  'textos/info.txt': { kind: 'text', content: INFO },
  'textos/opiniones.txt': { kind: 'text', content: OPINIONS },
  'fotos/Juan Pérez - frente del local.jpg': { kind: 'photo', content: JPG, width: 2400 },
  'fotos/chica.webp': { kind: 'photo', content: WEBP, width: 300 },
  'logos/logo.svg': { kind: 'logo', content: SVG },
};

let fx: Fixture;
afterEach(async () => {
  await fx?.cleanup();
});

/** A client folder with its files and an inventory that, like a real one, carries each hash and photo width. */
async function setup() {
  const entries = Object.entries(FILES).map(([file, { kind, content, width }]) => ({
    path: file,
    kind,
    detectedKind: kind,
    sha256: sha(content),
    ...(width === undefined ? {} : { width, height: width }),
    notices: [],
  }));
  const inventory = {
    version: 1,
    summary: { files: entries.length, ignored: 0, omitted: 0 },
    missing: [],
    entries,
    omitted: [],
  };
  fx = await makeFixture(
    Object.fromEntries(Object.entries(FILES).map(([file, { kind, content }]) => [file, { kind, content }])),
    { inventory },
  );
  return fx;
}
const content = (args: string[], input?: string) => fx.run(['content', SLUG, ...args], input);
const photosDir = () => path.join(fx.site, 'src', 'assets', 'photos');
const photoFiles = () => readdir(photosDir()).catch(() => [] as string[]);

/** Moves a client folder outside and leaves a junction to it: the same files, now behind a link (no privilege needed). */
async function replaceByLink(folder: string) {
  const outside = path.join(fx.work, 'afuera');
  await rename(path.join(fx.folder, folder), outside);
  await symlink(outside, path.join(fx.folder, folder), 'junction');
}

const PROPOSAL = {
  sections: [
    {
      value: { title: 'Servicios', items: ['Cambio de aceite', 'Frenos'] },
      source: 'textos/info.txt',
      quote: 'hacemos cambio de aceite y frenos',
    },
  ],
  team: [
    {
      value: { name: 'Ana', role: 'Mecánica' },
      source: 'textos/info.txt',
      quote: 'Ana Pérez es la mecánica principal',
      photo: 2,
      alt: 'Ana en el taller',
    },
  ],
  testimonials: [
    {
      value: { text: 'Muy buena atención, volvería siempre', author: { given: 'Marta', family: 'Gómez' } },
      source: 'textos/opiniones.txt',
      quote: 'Muy buena atención, volvería siempre',
    },
  ],
  gallery: [{ photo: 1, alt: 'El frente del taller', caption: 'El taller' }],
};

describe('show: items and the photos of the inventory, numbered (contracts/cli.md)', () => {
  it('lists the photos with their number and the low-resolution notice; nothing is written', async () => {
    await setup();
    const before = await fx.raw();
    const res = content([]);
    expect(res.status).toBe(0);
    expect(res.out).toContain('[1] fotos/Juan Pérez - frente del local.jpg (2400 px)');
    expect(res.out).toContain('[2] fotos/chica.webp (300 px; low resolution for: team, gallery, cover)');
    expect(res.out).toContain('No content proposed yet');
    expect(res.out).toContain('No cover confirmed: the site has no photo at the top nor when its link is shared');
    expect(await fx.raw()).toBe(before);
  });
});

describe('propose (stdin): validated whole, quotes against the files (AC-4, FR-004, FR-010)', () => {
  it('saves every item as found, with its source and quote, and shows them to confirm', async () => {
    await setup();
    const res = content(['propose', ...fx.clients()], JSON.stringify(PROPOSAL));
    expect(res.err).toBe('');
    expect(res.status).toBe(0);
    const step = await fx.step('content');
    expect(step.team[0]).toEqual({
      value: { name: 'Ana', role: 'Mecánica' },
      source: 'textos/info.txt',
      quote: 'Ana Pérez es la mecánica principal',
      photo: { file: 'fotos/chica.webp', sha256: sha(WEBP), alt: 'Ana en el taller' },
      state: 'found',
    });
    expect(step.gallery[0].state).toBe('found');
    expect(res.out).toContain('team');
    expect(res.out).toContain('[1] found: Ana · Mecánica');
    expect(res.out).toContain('"Ana Pérez es la mecánica principal"');
    expect(res.out).toContain('Notice: team[0].photo: fotos/chica.webp is under 480 px wide: low resolution');
    expect(res.out).toContain('To confirm: sections1, team1, testimonials1, gallery1');
    expect(await photoFiles()).toEqual([]);
  });

  it('one quote that is not in its file rejects the whole proposal naming it; nothing is written', async () => {
    await setup();
    const before = await fx.raw();
    const bad = structuredClone(PROPOSAL);
    bad.team.push({ ...bad.team[0], quote: 'Ana es la dueña del taller', photo: 1 } as (typeof bad.team)[0]);
    const res = content(['propose', ...fx.clients()], JSON.stringify(bad));
    expect(res.status).toBe(1);
    expect(res.err).toContain('proposal.team[1].quote: the quote is not in textos/info.txt');
    expect(await fx.raw()).toBe(before);
  });

  it.each([
    [
      'a source out of the inventory',
      { team: [{ ...PROPOSAL.team[0], source: 'otro.txt' }] },
      'proposal.team[0].source',
    ],
    [
      'a review platform',
      { testimonials: [{ ...PROPOSAL.testimonials[0], source: 'google.txt' }] },
      'proposal.testimonials[0].source',
    ],
    [
      'an author without a given name',
      { testimonials: [{ ...PROPOSAL.testimonials[0], value: { text: 't', author: {} } }] },
      'proposal.testimonials[0].value.author.given',
    ],
    ['a photo number out of the list', { gallery: [{ photo: 9, alt: 'x' }] }, 'proposal.gallery[0].photo'],
    ['a photo given by path', { gallery: [{ photo: 'fotos/chica.webp', alt: 'x' }] }, 'proposal.gallery[0].photo'],
    ['invalid JSON', 'not json', 'the proposal is not valid JSON'],
  ])('%s is rejected naming the field, nothing written', async (_case, proposal, named) => {
    await setup();
    const before = await fx.raw();
    const res = content(
      ['propose', ...fx.clients()],
      typeof proposal === 'string' ? proposal : JSON.stringify(proposal),
    );
    expect(res.status).toBe(1);
    expect(res.err).toContain(named);
    expect(await fx.raw()).toBe(before);
  });

  it('a source reached through a link is not read: the proposal is rejected', async () => {
    await setup();
    await replaceByLink('textos');
    const before = await fx.raw();
    const res = content(['propose', ...fx.clients()], JSON.stringify({ sections: PROPOSAL.sections }));
    expect(res.status).toBe(1);
    expect(res.err).toContain('proposal.sections[0].quote: ');
    expect(res.err).toContain('link');
    expect(await fx.raw()).toBe(before);
  });

  it('needs the client folders to check the quotes', async () => {
    await setup();
    const res = content(['propose'], JSON.stringify(PROPOSAL));
    expect(res.status).toBe(2);
    expect(res.err).toContain('content propose needs the root of the client folders');
  });
});

describe('confirm: Harvi confirms, and a photo is copied under its own name (AC-6, FR-006)', () => {
  it('copies the photo to src/assets/photos/<use>-<sha8>.<ext>, never with the client name, and records it', async () => {
    await setup();
    expect(content(['propose', ...fx.clients()], JSON.stringify(PROPOSAL)).status).toBe(0);
    const res = content(['confirm', 'gallery1', ...fx.clients()]);
    expect(res.err).toBe('');
    expect(res.status).toBe(0);
    const name = `gallery-${sha(JPG).slice(0, 8)}.jpg`;
    expect(await photoFiles()).toEqual([name]);
    expect(Buffer.from(await readFile(path.join(photosDir(), name)))).toEqual(Buffer.from(JPG));
    const step = await fx.step('content');
    expect(step.gallery[0]).toMatchObject({
      state: 'confirmed',
      confirmedBy: expect.stringMatching(/^Harvi, specmate content confirm, \d{4}-\d{2}-\d{2}$/),
      photo: { file: 'fotos/Juan Pérez - frente del local.jpg', copiedTo: `src/assets/photos/${name}` },
    });
    expect(step.team[0].state).toBe('found');
    expect(res.out).toContain(`Copied: src/assets/photos/${name}`);
    expect(res.out).toContain('To confirm: sections1, team1, testimonials1');
  });

  it('the cover is copied as cover-<sha8>, and the notice of a site without one goes away (T015)', async () => {
    await setup();
    const proposal = { cover: [{ photo: 1, alt: 'El frente del taller' }] };
    expect(content(['propose', ...fx.clients()], JSON.stringify(proposal)).status).toBe(0);
    // Only proposed it is not published, so the notice stays.
    expect(content([]).out).toContain('No cover confirmed');
    const res = content(['confirm', 'cover1', ...fx.clients()]);
    expect(res.err).toBe('');
    expect(await photoFiles()).toEqual([`cover-${sha(JPG).slice(0, 8)}.jpg`]);
    expect(res.out).not.toContain('No cover confirmed');
    expect(content(['remove', 'cover1']).status).toBe(0);
    expect(await photoFiles()).toEqual([]);
  });

  it('confirm all copies every photo; texts need no client folder', async () => {
    await setup();
    content(['propose', ...fx.clients()], JSON.stringify({ sections: PROPOSAL.sections }));
    expect(content(['confirm', 'sections']).status).toBe(0);
    content(['propose', ...fx.clients()], JSON.stringify(PROPOSAL));
    const res = content(['confirm', 'all', ...fx.clients()]);
    expect(res.status).toBe(0);
    expect((await photoFiles()).sort()).toEqual(
      [`gallery-${sha(JPG).slice(0, 8)}.jpg`, `team-${sha(WEBP).slice(0, 8)}.webp`].sort(),
    );
    expect(res.out).toContain('To confirm: nothing');
    const again = content(['confirm', 'all', ...fx.clients()]);
    expect(again.status).toBe(1);
    expect(again.err).toContain('nothing to confirm');
  });

  it('a photo to copy without the client folders fails, and nothing changes', async () => {
    await setup();
    content(['propose', ...fx.clients()], JSON.stringify(PROPOSAL));
    const before = await fx.raw();
    const res = content(['confirm', 'gallery1']);
    expect(res.status).toBe(1);
    expect(res.err).toContain('--clients');
    expect(await fx.raw()).toBe(before);
    expect(await photoFiles()).toEqual([]);
  });

  it('a photo that changed since the inventory fails naming it; nothing is copied or confirmed', async () => {
    await setup();
    content(['propose', ...fx.clients()], JSON.stringify(PROPOSAL));
    await writeFile(path.join(fx.folder, 'fotos', 'Juan Pérez - frente del local.jpg'), Uint8Array.from([...JPG, 9]));
    const before = await fx.raw();
    const res = content(['confirm', 'all', ...fx.clients()]);
    expect(res.status).toBe(1);
    expect(res.err).toContain('gallery1: fotos/Juan Pérez - frente del local.jpg changed since the inventory');
    expect(await fx.raw()).toBe(before);
    expect(await photoFiles()).toEqual([]);
  });

  it('a photo reached through a link is never read nor copied', async () => {
    await setup();
    content(['propose', ...fx.clients()], JSON.stringify(PROPOSAL));
    await replaceByLink('fotos');
    const before = await fx.raw();
    const res = content(['confirm', 'gallery1', ...fx.clients()]);
    expect(res.status).toBe(1);
    expect(res.err).toContain('gallery1: ');
    expect(res.err).toContain('link');
    expect(await fx.raw()).toBe(before);
    expect(await photoFiles()).toEqual([]);
  });

  it('the photos folder of the site as a link is refused', async () => {
    await setup();
    content(['propose', ...fx.clients()], JSON.stringify(PROPOSAL));
    const outside = path.join(fx.work, 'otra-carpeta');
    await mkdir(outside);
    await mkdir(path.join(fx.site, 'src', 'assets'), { recursive: true });
    await symlink(outside, photosDir(), 'junction');
    const before = await fx.raw();
    const res = content(['confirm', 'gallery1', ...fx.clients()]);
    expect(res.status).toBe(1);
    expect(res.err).toContain('is a link or not a folder');
    expect(await fx.raw()).toBe(before);
    expect(await readdir(outside)).toEqual([]);
  });
});

describe('remove: the item leaves, and its copy when nothing else uses it', () => {
  it('deletes the copy of a removed photo; a found item leaves no file behind', async () => {
    await setup();
    content(['propose', ...fx.clients()], JSON.stringify(PROPOSAL));
    content(['confirm', 'gallery1', ...fx.clients()]);
    const res = content(['remove', 'gallery1']);
    expect(res.status).toBe(0);
    expect(res.out).toContain(`Removed: src/assets/photos/gallery-${sha(JPG).slice(0, 8)}.jpg`);
    expect(await photoFiles()).toEqual([]);
    expect((await fx.step('content')).gallery).toEqual([]);
    expect(content(['remove', 'team1']).status).toBe(0);
    expect((await fx.step('content')).team).toEqual([]);
  });

  it('a number out of range fails naming it, and nothing changes', async () => {
    await setup();
    content(['propose', ...fx.clients()], JSON.stringify(PROPOSAL));
    const before = await fx.raw();
    const res = content(['remove', 'team5']);
    expect(res.status).toBe(1);
    expect(res.err).toContain('team5: "5" is not between 1 and 1');
    expect(await fx.raw()).toBe(before);
  });
});

describe('usage (exit 2)', () => {
  it.each([
    [['frobnicate'], 'unknown content subcommand'],
    [['confirm'], 'content confirm needs one target'],
    [['remove'], 'content remove needs one target'],
    [['remove', 'team1', '--clients', 'x'], 'content remove does not take --clients'],
    [['propose', 'x'], 'content propose reads the proposal from stdin'],
    [['extra'], 'unknown content subcommand'],
  ])('%j', async (args, problem) => {
    await setup();
    const res = content(args);
    expect(res.status).toBe(2);
    expect(res.err).toContain(problem);
  });
});

describe('the author of a testimonial is shown as it is published (security review of US-25, M2)', () => {
  const propose = (author: object) => {
    const [testimonial] = PROPOSAL.testimonials;
    const value = { ...testimonial?.value, author };
    return content(['propose', ...fx.clients()], JSON.stringify({ testimonials: [{ ...testimonial, value }] }));
  };

  it('with the family name apart, only its initial; all in given, whole and with a notice', async () => {
    await setup();
    const apart = propose({ given: 'Marta', family: 'Gómez' });
    expect(apart.out).toContain('Marta Gómez (published as "Marta G.")');
    expect(apart.out).not.toContain('Notice: testimonials');
    const whole = propose({ given: 'Marta Gómez' });
    expect(whole.status).toBe(0);
    expect(whole.out).toContain('Marta Gómez (published as "Marta Gómez")');
    expect(whole.out).toContain('Notice: testimonials[0].value.author.given: "Marta Gómez" is published whole');
    expect(content([]).out).toContain('(published as "Marta Gómez")');
  });
});

describe('logo stays as it was (US-18)', () => {
  it('logo file still copies to src/assets/brand/; content confirm does not touch it', async () => {
    await setup();
    expect(fx.run(['logo', SLUG, 'file', '1', '--alt', 'Logo inventado', ...fx.clients()]).status).toBe(0);
    const logo = await fx.step('logo');
    expect(logo.light.copiedTo).toBe('src/assets/brand/logo-claro.svg');
    expect(await photoFiles()).toEqual([]);
    content(['propose', ...fx.clients()], JSON.stringify(PROPOSAL));
    expect(content(['confirm', 'all', ...fx.clients()]).status).toBe(0);
    expect(await fx.step('logo')).toEqual(logo);
    expect(await readdir(path.join(fx.site, 'src', 'assets', 'brand'))).toEqual(['logo-claro.svg']);
    expect(await readFile(path.join(fx.site, 'src', 'assets', 'brand', 'logo-claro.svg'), 'utf8')).toBe(SVG);
  });
});
