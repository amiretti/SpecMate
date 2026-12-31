// Rules (US-27 FR-005, FR-008, FR-010; AC-8; T007), in Chromium, on the garage of the pilot: at 360 px an address of 30
// characters and a phone number are read whole; the confirmed price is read as written even when its "desde" is set
// apart; a free section of one paragraph never looks like the list of services; a section with one datum fills its
// width; two people, one without a photo, look alike, and a role is not said twice; Contacto touches the footer.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';
import section from './fixtures/sites/section.mjs';
import workshop, { COMPOSITION } from './fixtures/sites/workshop.mjs';
import { buildSite, root, writeFixturePhotos } from './lib/build.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const EMAIL = 'turnos@boxes-del-sur-x.example';
const garage = structuredClone(workshop);
const { brief } = garage;
brief.contact.email.address = EMAIL;
const [list, note] = brief.sections;
brief.sections = [
  list,
  {
    ...note,
    id: 'presupuesto',
    title: 'Presupuesto por escrito',
    body: 'Antes de tocar el auto mandamos el presupuesto.',
  },
  note,
];
const [carla] = brief.team;
brief.team = [
  { ...carla, bio: `${carla.role} desde hace 20 años.` },
  {
    ...carla,
    name: 'Diego Luna',
    role: 'Electricista',
    bio: 'Se ocupa del diagnóstico.',
    photo: section.brief.team[0].photo,
  },
];

describe('the sections of the garage (Chromium)', { concurrency: false }, () => {
  let copy;
  let browser;
  let server;
  before(async () => {
    copy = await templateCopy();
    await writeFixturePhotos('section', copy);
    const tokens = await readFile(path.join(root, 'test', 'fixtures', 'tokens', 'workshop.json'), 'utf8');
    await writeFile(path.join(copy, 'src', 'data', 'tokens.json'), tokens);
    const data = path.join(copy, 'garage.relevamiento.json');
    await writeFile(data, JSON.stringify(garage));
    const out = path.join(copy, 'out-garage');
    const built = buildSite({ data, out, site: copy, composition: COMPOSITION });
    assert.equal(built.status, 0, built.output);
    server = await serve(out);
    browser = await chromium.launch();
  });
  after(async () => {
    await browser?.close();
    await server?.close();
    if (copy) await removeCopy(copy);
  });

  async function on(width, measure, argument) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    try {
      await page.goto(`${server.url}/`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      return await page.evaluate(measure, argument);
    } finally {
      await page.close();
    }
  }

  it('at 360 px the address and the phone number are whole, in Contacto and in the footer (AC-8)', async () => {
    assert.equal(EMAIL.length, 30);
    const seen = await on(360, () => {
      const plain = (text) => text.replaceAll('\u00a0', ' ').replaceAll('\u2011', '-');
      const lines = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const place = node.parentElement.closest('#contacto, footer');
        const text = plain(node.data).trim();
        if (!place || !/@|\d{4}/.test(text)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
        lines.push([place.tagName, text, tops.size]);
      }
      const { scrollWidth, clientWidth } = document.documentElement;
      return { lines, sideways: scrollWidth - clientWidth };
    });
    assert.equal(seen.sideways, 0);
    for (const place of ['SECTION', 'FOOTER'])
      for (const text of [EMAIL, brief.contact.phone.display])
        assert.ok(
          seen.lines.some(([where, line, tops]) => where === place && line.endsWith(text) && tops === 1),
          `${text} whole in ${place}: ${JSON.stringify(seen.lines)}`,
        );
  });

  it('each price reads exactly as confirmed; one leads, and its "desde" is smaller than the number', async () => {
    const seen = await on(1280, () =>
      [...document.querySelectorAll('#precios .price')].map((node) => ({
        text: node.textContent.trim(),
        size: Math.max(
          ...[node, ...node.querySelectorAll('*')].map((n) => Number.parseFloat(getComputedStyle(n).fontSize)),
        ),
        color: getComputedStyle(node).color,
        from: node.querySelector('.from') && Number.parseFloat(getComputedStyle(node.querySelector('.from')).fontSize),
      })),
    );
    assert.deepEqual(
      seen.map((p) => p.text),
      brief.prices.map((p) => p.price),
    );
    assert.ok(
      seen.slice(1).every((p) => p.color !== seen[0].color),
      'the first one is lit, alone',
    );
    assert.ok(seen[1].from && seen[1].from < seen[1].size, 'the "desde" is set apart');
  });

  it('the prices compare at a glance: their concepts share one line, and none sits on a block like a button', async () => {
    const { tops, painted } = await on(1280, () => ({
      tops: [...document.querySelectorAll('#precios h3')].map((node) => Math.round(node.getBoundingClientRect().top)),
      painted: [...document.querySelectorAll('#precios li')].map(
        (node) => getComputedStyle(node, '::before').content !== 'none',
      ),
    }));
    assert.equal(new Set(tops).size, 1, JSON.stringify(tops));
    assert.ok(painted.every((p) => !p));
  });

  it('nothing under the cover speaks louder than the name of the business', async () => {
    const sizes = await on(1280, () =>
      ['h1', '.featured p', '#contacto .lead a', '#precios .amount'].map((selector) =>
        Number.parseFloat(getComputedStyle(document.querySelector(selector)).fontSize),
      ),
    );
    for (const size of sizes.slice(1)) assert.ok(size <= sizes[0], JSON.stringify(sizes));
    assert.ok(sizes[1] <= sizes[0] * 0.75, 'the quote is a quote');
  });

  it('each action is next to its datum: "Cómo llegar" to the address, the other channel to the button', async () => {
    const gaps = await on(1280, () => {
      const text = (selector) => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector(selector));
        return range.getBoundingClientRect();
      };
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      const [button, address] = [box('#ubicacion .directions'), text('#ubicacion address')];
      return [
        // Beside it, or under it when both do not fit in a line.
        button.top >= address.bottom ? button.top - address.bottom : button.left - address.right,
        box('#contacto .rest ul').left - box('#contacto .rest > a').right,
      ];
    });
    for (const gap of gaps) assert.ok(gap > 0 && gap <= 72, JSON.stringify(gaps));
  });

  for (const width of [360, 1280])
    it(`a free section of one paragraph does not share the structure of the list, at ${width} px`, async () => {
      const [services, ...notes] = await on(
        width,
        (ids) =>
          ids.map((id) => {
            const node = document.getElementById(id);
            const title = node.querySelector('h2');
            const box = title.getBoundingClientRect();
            const content = node.querySelector('li, p').getBoundingClientRect();
            return {
              size: Number.parseFloat(getComputedStyle(title).fontSize),
              top: box.top,
              left: Math.round(box.left),
              content: Math.round(content.left),
              beside: content.left >= box.right,
            };
          }),
        brief.sections.map((s) => s.id),
      );
      for (const n of notes) assert.ok(n.size <= services.size * 0.75, JSON.stringify({ services, n }));
      if (width === 1280) {
        assert.ok(
          services.beside && notes.every((n) => !n.beside),
          'the title of the list goes beside, a note is stacked',
        );
        assert.equal(notes[0].top, notes[1].top, 'the notes share one row');
        assert.equal(notes[1].left, services.content, 'the second note starts where the list does');
      }
    });

  it('Nosotros, Horarios and Ubicación with one datum use the width of the page (FR-008)', async () => {
    const widths = await on(1280, () =>
      ['nosotros', 'horarios', 'ubicacion'].map((id) => {
        const box = document.querySelector(`#${id} .container`).getBoundingClientRect();
        const range = document.createRange();
        const right = [...document.querySelectorAll(`#${id} :is(p, dt, dd, address, a)`)].map((node) => {
          range.selectNodeContents(node);
          return range.getBoundingClientRect().right;
        });
        return [id, (Math.max(...right) - box.left) / box.width];
      }),
    );
    for (const [id, used] of widths) assert.ok(used >= 0.75, `${id} uses ${Math.round(used * 100)} % of the width`);
  });

  it('a person without a photo has a mark of the same size, and a role the bio repeats is said once', async () => {
    const people = await on(1280, () =>
      [...document.querySelectorAll('#equipo li')].map((li) => {
        const { width, height } = li.querySelector('.portrait').getBoundingClientRect();
        return { size: [width, height], text: li.textContent.replace(/\s+/g, ' ').trim() };
      }),
    );
    assert.deepEqual(people[0].size, people[1].size);
    assert.equal(people[0].text, `${carla.name} ${carla.role} desde hace 20 años.`);
    assert.equal(people[1].text, 'Diego Luna Electricista Se ocupa del diagnóstico.');
  });

  for (const width of [360, 1280])
    it(`Contacto touches the footer at ${width} px`, async () => {
      const gap = await on(width, () => {
        const top = (node) => node.getBoundingClientRect();
        return top(document.querySelector('footer')).top - top(document.getElementById('contacto')).bottom;
      });
      assert.ok(Math.abs(gap) < 1, `${gap} px between both`);
    });
});
