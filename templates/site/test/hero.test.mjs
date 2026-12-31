// Rules (US-27 FR-001, FR-002, FR-003, FR-009, FR-010; AC-3; plan decisions 2, 4, 5 and 10; T006): over dist/, the
// three covers show the confirmed differentiator, escaped, and one main button that says the action and links to a
// confirmed datum; without that datum there is no button. A differentiator that says the same as the tagline shows once.
// The picture is the confirmed photo; without it, the drawing of the trade; without a drawing, the initial of the name.
// Archivo Black is published only for a site whose headings are Arial Black.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { run as checkHtml } from '../scripts/controls/html.mjs';
import { ownDifferentiator } from '../src/lib/hero.ts';
import { buildTokensCss, headingStack } from '../src/lib/tokens.ts';
import workshop, { DIFFERENTIATOR } from './fixtures/sites/workshop.mjs';
import { buildSite, root } from './lib/build.mjs';
import { tags, visibleText } from './lib/html.mjs';
import { findInlineCode, listFiles } from './lib/scan.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const HEROES = ['Banda', 'Centrada', 'Clasica'];
const ADDRESS = 'Bulones 455';
const count = (text, piece) => text.split(piece).length - 1;
const tokensFile = path.join(root, 'test', 'fixtures', 'tokens', 'workshop.json');

describe('the differentiator shows when it says something the tagline does not (plan decision 2)', () => {
  const own = (differentiator, tagline = 'Turnos en el día') => ownDifferentiator({ differentiator, tagline });
  it('absent or equal, with other case, spaces or final stop, there is none', () => {
    assert.equal(own(undefined), undefined);
    for (const text of ['Turnos en el día', ' turnos  en el DÍA. ']) assert.equal(own(text), undefined);
    assert.equal(own('Turnos en el día y con garantía.'), 'Turnos en el día y con garantía.');
  });
});

describe('Archivo Black stands in for Arial Black (plan decision 10)', () => {
  it('only a stack that names Arial Black gets it first', () => {
    assert.equal(headingStack('"Arial Black", Arial, sans-serif'), '"Archivo Black", "Arial Black", Arial, sans-serif');
    assert.equal(headingStack("'arial black',serif"), '"Archivo Black", \'arial black\',serif');
    for (const stack of ['Georgia, serif', 'Arial, sans-serif', '"Arial Black Narrow", serif'])
      assert.equal(headingStack(stack), stack);
  });

  it('the token contract does not change: tokens.css gets the family from the same token', async () => {
    const css = buildTokensCss(JSON.parse(await readFile(tokensFile, 'utf8')));
    assert.match(css, /--font-heading: "Archivo Black", "Arial Black", Arial, sans-serif;/);
  });
});

describe('the covers of a built site', { concurrency: false }, () => {
  let copy;
  const pages = {};
  const fonts = {};
  before(async () => {
    copy = await templateCopy();
    const build = async (name, hero, change = () => {}, drawing = 'taller-mecanico') => {
      const relevamiento = structuredClone(workshop);
      change(relevamiento.brief);
      const data = path.join(copy, `${name}.relevamiento.json`);
      await writeFile(data, JSON.stringify(relevamiento));
      const out = path.join(copy, `out-${name}`);
      const sections = [hero, 'services/Clasica', 'location/Clasica', 'contact/Clasica'].map((key) => ({
        key,
        reason: 'r',
      }));
      const built = buildSite({
        data,
        out,
        site: copy,
        composition: { $schemaVersion: 1, sections, ...(drawing && { drawing }) },
      });
      assert.equal(built.status, 0, built.output);
      pages[name] = await readFile(path.join(out, 'index.html'), 'utf8');
      fonts[name] = (await listFiles(out)).map((f) => path.basename(f)).filter((f) => f.startsWith('archivo-black'));
      pages[`${name}:svg`] = (await listFiles(out)).filter((f) => f.endsWith('.svg')).map((f) => path.basename(f));
    };
    await build('example-tokens', 'hero/Banda');
    await mkdir(path.join(copy, 'src', 'data'), { recursive: true });
    await writeFile(path.join(copy, 'src', 'data', 'tokens.json'), await readFile(tokensFile, 'utf8'));
    for (const hero of HEROES) {
      await build(`quote-${hero}`, `hero/${hero}`, (brief) => {
        brief.differentiator.text = '<img src=x onerror=alert(1)> & "nada" que no esté ahí';
      });
      await build(`book-${hero}`, `hero/${hero}`, (brief) => {
        brief.action.value = 'book';
        delete brief.contact.phone;
        brief.differentiator.text = `${brief.tagline.text}.`;
      });
      await build(`visit-${hero}`, `hero/${hero}`, (brief) => (brief.action.value = 'visit'));
      await build(`lost-${hero}`, `hero/${hero}`, (brief) => {
        brief.action.value = 'visit';
        delete brief.address;
        delete brief.differentiator;
      });
    }
    await build('initial', 'hero/Banda', () => {}, null);
    await build('photo', 'hero/Banda', (brief) => {
      brief.image = {
        ...brief.name,
        text: undefined,
        file: 'src/assets/photos/vidriera.jpg',
        alt: 'Frente del taller',
      };
    });
  });
  after(async () => {
    if (copy) await removeCopy(copy);
  });

  const coverOf = (name) => pages[name].match(/<div\b[^>]*data-scale="display"[\s\S]*?<\/section>/)?.[0] ?? '';
  const coverText = (name) => visibleText(`<body>${coverOf(name)}</body>`);
  const buttons = (name) => {
    const cover = coverOf(name);
    return tags(cover, 'a').map((a) => ({ href: a.href.replaceAll('&amp;', '&'), rel: a.rel }));
  };

  for (const hero of HEROES) {
    it(`hero/${hero}, quote: "Pedir presupuesto" to the confirmed phone, and the differentiator escaped`, () => {
      const cover = coverOf(`quote-${hero}`);
      assert.deepEqual(buttons(`quote-${hero}`), [{ href: 'tel:+541100000202', rel: undefined }]);
      assert.match(cover, /<a\b[^>]*>\s*Pedir\spresupuesto\s*<\/a>/);
      assert.match(cover, /&lt;img src=x onerror=alert\(1\)&gt; &amp; (?:"|&quot;)nada(?:"|&quot;) que no esté ahí/);
      assert.doesNotMatch(cover, /<img\b/);
    });

    it(`hero/${hero}, book without a phone: "Reservar" to the confirmed e-mail; an equal differentiator shows once`, () => {
      assert.deepEqual(
        buttons(`book-${hero}`).map((b) => b.href),
        ['mailto:turnos@boxes-inventados.example'],
      );
      const text = coverText(`book-${hero}`);
      assert.match(text, /Reservar/);
      assert.equal(count(text, workshop.brief.tagline.text), 1);
    });

    it(`hero/${hero}, visit: "Cómo llegar" to the confirmed address; without it, no button`, () => {
      const [button, ...others] = buttons(`visit-${hero}`);
      // The apps a phone may choose, in the closed popover: every link goes to the same confirmed address.
      assert.deepEqual(
        others.map((b) => new URL(b.href).hostname),
        ['www.google.com', 'waze.com', 'maps.apple.com'],
      );
      for (const b of others) {
        assert.ok(decodeURIComponent(b.href.replaceAll('+', ' ')).includes(ADDRESS), b.href);
        assert.equal(b.rel, 'noopener noreferrer');
      }
      assert.match(coverText(`visit-${hero}`), /Cómo llegar/);
      assert.ok(decodeURIComponent(button.href.replaceAll('+', ' ')).includes(ADDRESS), button.href);
      assert.equal(button.rel, 'noopener noreferrer');
      assert.deepEqual(buttons(`lost-${hero}`), []);
      assert.equal(coverText(`lost-${hero}`).includes(DIFFERENTIATOR), false);
    });
  }

  it('the HTML of each cover is valid, its button to a phone included', async () => {
    for (const hero of HEROES)
      assert.deepEqual((await checkHtml(path.join(copy, `out-quote-${hero}`))).violations, [], hero);
  });

  it('without a photo the cover shows the drawing, inline, decorative and with no code or style in it', () => {
    const cover = coverOf('visit-Banda');
    const drawing = cover.match(/<svg\b[\s\S]*?<\/svg>/)?.[0] ?? '';
    assert.match(drawing, /var\(--color-secondary\)/);
    assert.match(cover, /aria-hidden="true"[^>]*>\s*<svg\b|<svg\b[^>]*aria-hidden="true"/);
    assert.deepEqual(
      findInlineCode(pages['visit-Banda'].replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '')),
      [],
    );
    assert.deepEqual(pages['visit-Banda:svg'], ['favicon.svg'], 'it is not published as a file too');
  });

  it('with a confirmed photo there is no drawing, and without either the initial of the name takes its place', () => {
    assert.match(coverOf('photo'), /<picture\b/);
    assert.doesNotMatch(coverOf('photo'), /<svg\b/);
    assert.doesNotMatch(coverOf('initial'), /<svg\b|<picture\b/);
    assert.match(coverOf('initial'), /<[a-z]+\b[^>]*aria-hidden="true"[^>]*>\s*<[a-z]+\b[^>]*>\s*B\s*</);
  });

  it('Archivo Black is published only for the site that names Arial Black', () => {
    assert.deepEqual(fonts['example-tokens'], []);
    assert.equal(fonts['visit-Banda'].length, 1);
    assert.match(fonts['visit-Banda'][0], /^archivo-black-latin-400-normal\..*woff2$/);
  });

  it('the menu links to the first free section of the page as "Servicios" (FR-010)', () => {
    const links = tags(pages['visit-Banda'].match(/<nav\b[\s\S]*?<\/nav>/)[0], 'a').map((a) => a.href);
    assert.equal(links.filter((href) => href === '/#servicios').length, 2, 'in the bar and in the menu');
  });
});
